/**
 * @file Deteksi pinch 4 jari berbasis bantalan distal pad-to-pad adaptif (2.5D/3D),
 * fusi `worldLandmarks` tahan noise Z monokular, skor disambiguasi Tengah <-> Manis,
 * hysteresis adaptif, dan pemulihan suppression bebas deadlock.
 * PIC: Anggota 1.
 */
import {
  LANE_FINGER_TIPS,
  LM,
  dist2D,
  distThumbToFingerPadImg,
  distThumbToFingerPadWorld,
  fingerCurl3D,
  fingerCurl3DNorm,
  palmFrontalRatio2D,
  robustPalmSize3D,
  robustPalmSize3DNorm,
} from "./geometry.js";

const MAX_MISSING_FRAMES = 2;

/**
 * @typedef {Object} PinchResult
 * @property {boolean[]} pressed Status tekan tiap jalur (0..3) setelah frame ini.
 * @property {number[]} events Jalur yang BARU ditekan pada frame ini (rising edge).
 * @property {number[] | null} distances d_norm tiap jari, null jika tangan tidak terdeteksi.
 * @property {number[] | null} [curls] Kelengkungan (0..1) tiap jari untuk diagnostik debug.
 * @property {boolean[]} [suppressed] Status jari tertahan oleh closest-finger lock.
 * @property {number} [pending] Jalur tertunda (-1 karena trigger langsung di frame pertama).
 * @property {"3D"|"2D+Z"|"none"} [mode] Sumber geometri 3D yang aktif.
 */

export class PinchDetector {
  /**
   * @param {Object} opts
   * @param {number[]} opts.pressThresholds Ambang tekan per jari.
   * @param {number} opts.releaseGap Selisih ambang lepas maksimum terhadap ambang tekan.
   * @param {number} opts.aspect Lebar / tinggi frame kamera.
   */
  constructor({ pressThresholds, releaseGap, aspect }) {
    this.press = [...pressThresholds];
    this.releaseGap = releaseGap;
    this.aspect = aspect;
    this.pressed = [false, false, false, false];
    /** Jari yang "kalah" closest-finger lock; tertahan sampai dilepas atau benar-benar dijepit ulang. */
    this.suppressed = [false, false, false, false];
    /** Jarak minimum yang pernah dicapai tiap jari selama status pressed (untuk hysteresis adaptif). */
    this._minD = [Infinity, Infinity, Infinity, Infinity];
    /** Jarak terjauh sejak jari ditandai suppressed (untuk mendeteksi jepitan baru tanpa deadlock). */
    this._suppressedMaxD = [0, 0, 0, 0];
    /** Penghitung frame kontak stabil pada jari suppressed untuk pemulihan anti-deadlock. */
    this._suppressedHold = [0, 0, 0, 0];
    /** Jarak frame sebelumnya untuk menghitung kecepatan mendekat (closing delta). */
    this._prevD = null;
    this._lastDistances = null;
    this._lastCurls = null;
    /** @type {"3D"|"2D+Z"|"none"} */
    this._lastMode = "none";
    this._missingFrames = 0;
    this._pendingLane = -1;
    this._pendingFrames = 0;
  }

  /** Kembalikan semua jari ke kondisi lepas (mis. saat tangan hilang cukup lama). */
  reset() {
    this.pressed.fill(false);
    this.suppressed.fill(false);
    this._minD.fill(Infinity);
    this._suppressedMaxD.fill(0);
    this._suppressedHold.fill(0);
    this._prevD = null;
    this._lastDistances = null;
    this._lastCurls = null;
    this._lastMode = "none";
    this._missingFrames = 0;
    this._pendingLane = -1;
    this._pendingFrames = 0;
  }

  /**
   * Proses satu frame landmark.
   * @param {Array<{x:number,y:number,z?:number}> | null} lm 21 landmark gambar atau null.
   * @param {Array<{x:number,y:number,z?:number}> | null} [worldLm=null] 21 worldLandmark 3D (meter) dari MediaPipe.
   * @returns {PinchResult}
   */
  update(lm, worldLm = null) {
    if (!lm) {
      this._missingFrames++;
      this._pendingLane = -1;
      this._pendingFrames = 0;
      if (this._missingFrames > MAX_MISSING_FRAMES) {
        this.reset();
        return {
          pressed: [false, false, false, false],
          events: [],
          distances: null,
          curls: null,
          suppressed: [false, false, false, false],
          pending: -1,
          mode: "none",
        };
      }
      // Toleransi 1-2 frame dropout kamera/MediaPipe agar hold note tidak putus & tidak double-trigger.
      return {
        pressed: [...this.pressed],
        events: [],
        distances: this._lastDistances ? [...this._lastDistances] : null,
        curls: this._lastCurls ? [...this._lastCurls] : null,
        suppressed: [...this.suppressed],
        pending: -1,
        mode: this._lastMode,
      };
    }

    // 1) Rasio frontal telapak & jarak segmen pad-to-pad dengan bobot Z adaptif terhadap sudut tangan.
    const frontal = palmFrontalRatio2D(lm, this.aspect);
    const zWeightImg = 0.14 + (1 - frontal) * 0.42;
    const zWeightWorld = 0.2 + (1 - frontal) * 0.5;

    const palmImg = robustPalmSize3DNorm(lm, this.aspect, zWeightImg);
    if (palmImg < 1e-6) {
      return {
        pressed: [...this.pressed],
        events: [],
        distances: this._lastDistances ? [...this._lastDistances] : null,
        curls: this._lastCurls ? [...this._lastCurls] : null,
        suppressed: [...this.suppressed],
        pending: -1,
        mode: this._lastMode,
      };
    }
    this._missingFrames = 0;

    const dImg = [0, 1, 2, 3].map(
      (i) => distThumbToFingerPadImg(lm, i, this.aspect, zWeightImg) / palmImg,
    );
    const d2DTip = [0, 1, 2, 3].map(
      (i) => dist2D(lm[LM.THUMB_TIP], lm[LANE_FINGER_TIPS[i]], this.aspect) / palmImg,
    );

    const palmWorld = worldLm ? robustPalmSize3D(worldLm) : 0;
    const hasWorld = palmWorld >= 1e-4;
    /** @type {number[]} */
    let d;
    /** @type {number[]} */
    let curls;
    if (hasWorld) {
      const dWorld = [0, 1, 2, 3].map(
        (i) => distThumbToFingerPadWorld(worldLm, i, zWeightWorld) / palmWorld,
      );
      d = [0, 1, 2, 3].map((i) =>
        frontal >= 0.55
          ? Math.min(dImg[i], 0.5 * dWorld[i] + 0.5 * dImg[i])
          : 0.6 * dWorld[i] + 0.4 * dImg[i],
      );
      curls = [0, 1, 2, 3].map((i) =>
        Math.max(fingerCurl3D(worldLm, i), fingerCurl3DNorm(lm, i, this.aspect, zWeightImg)),
      );
    } else {
      d = dImg;
      curls = [0, 1, 2, 3].map((i) => fingerCurl3DNorm(lm, i, this.aspect, zWeightImg));
    }

    // 2) Skor dominansi tanpa jeda 1-frame agar ketukan cepat jari Tengah & Manis langsung terpicu.
    const closing = [0, 1, 2, 3].map((i) => (this._prevD ? Math.max(0, this._prevD[i] - d[i]) : 0));
    const scores = [0, 1, 2, 3].map(
      (i) =>
        0.74 * d[i] +
        0.26 * Math.min(d2DTip[i], d[i] + 0.16) -
        0.05 * curls[i] -
        0.14 * Math.min(0.18, closing[i]),
    );
    this._pendingLane = -1;
    this._pendingFrames = 0;

    // 3) Hysteresis adaptif responsif untuk jari yang sedang ditekan.
    for (let i = 0; i < 4; i++) {
      if (!this.pressed[i]) continue;
      this._minD[i] = Math.min(this._minD[i], d[i]);
      const absRelease = d[i] > this.press[i] + this.releaseGap;
      const adaptiveRelease = d[i] > this.press[i] + 0.008 && d[i] > this._minD[i] + 0.08;
      if (absRelease || adaptiveRelease) {
        this.pressed[i] = false;
        this._minD[i] = Infinity;
      }
    }

    // 4) Pemulihan suppression bebas deadlock untuk transisi cepat Tengah <-> Manis.
    const anyPressed = this.pressed.some(Boolean);
    for (let i = 0; i < 4; i++) {
      if (!this.suppressed[i]) continue;
      this._suppressedMaxD[i] = Math.max(this._suppressedMaxD[i], d[i]);
      const canLegatoOverride =
        anyPressed &&
        this.pressed.every(
          (p, j) =>
            !p ||
            (j !== i &&
              (d[j] > this._minD[j] + 0.045 || d[j] > this.press[j] * 0.92) &&
              scores[i] < scores[j] - 0.03),
        );
      const readyToRecover = !anyPressed || canLegatoOverride;
      const openedClear = d[i] >= this.press[i] + 0.01;
      const activelyReclosing =
        readyToRecover &&
        (this._suppressedMaxD[i] - d[i] >= 0.024 || closing[i] >= 0.02) &&
        d[i] < this.press[i] * 0.95;
      const clearlyClosest =
        readyToRecover &&
        d[i] < this.press[i] * 0.86 &&
        [0, 1, 2, 3].every((j) => j === i || d[i] <= d[j] - 0.03);

      let holdRecovered = false;
      if (
        !anyPressed &&
        d[i] < this.press[i] * 0.92 &&
        closing[i] >= -0.008 &&
        [0, 1, 2, 3].every((j) => j === i || scores[i] <= scores[j])
      ) {
        this._suppressedHold[i]++;
        holdRecovered = this._suppressedHold[i] >= 2;
      } else {
        this._suppressedHold[i] = 0;
      }

      if (openedClear || activelyReclosing || clearlyClosest || holdRecovered) {
        this.suppressed[i] = false;
        this._suppressedMaxD[i] = 0;
        this._suppressedHold[i] = 0;
      }
    }

    // 5) Kandidat tekan baru (dengan penjaga kelengkungan agar telapak datar miring tidak false-trigger).
    const postureOk = (i) => curls[i] >= 0.045 && (frontal >= 0.45 || curls[i] >= 0.13);
    const candidates = [];
    for (let i = 0; i < 4; i++) {
      if (!this.pressed[i] && !this.suppressed[i] && d[i] < this.press[i] && postureOk(i)) {
        candidates.push(i);
      }
    }

    const events = [];
    if (candidates.length > 0) {
      const winner = candidates.reduce((best, i) => (scores[i] < scores[best] ? i : best));

      // Transfer legato mulus saat jari lama mulai terangkat dan jari baru sudah unggul jelas.
      for (let j = 0; j < 4; j++) {
        if (
          this.pressed[j] &&
          (d[j] > this._minD[j] + 0.045 || d[j] > this.press[j] * 0.92) &&
          scores[winner] < scores[j] - 0.02
        ) {
          this.pressed[j] = false;
          this._minD[j] = Infinity;
        }
      }

      const stillHeld = this.pressed.some((p, j) => p && scores[j] <= scores[winner] + 0.025);
      if (stillHeld) {
        for (const i of candidates) {
          this.suppressed[i] = true;
          this._suppressedMaxD[i] = Math.max(this._suppressedMaxD[i], d[i]);
          this._suppressedHold[i] = 0;
        }
      } else {
        for (let j = 0; j < 4; j++) {
          if (this.pressed[j]) {
            this.pressed[j] = false;
            this._minD[j] = Infinity;
          }
        }
        this.pressed[winner] = true;
        this._minD[winner] = d[winner];
        events.push(winner);
        for (const i of candidates) {
          if (i !== winner) {
            this.suppressed[i] = true;
            this._suppressedMaxD[i] = d[i];
            this._suppressedHold[i] = 0;
          }
        }
      }
    }

    const mode = hasWorld ? "3D" : "2D+Z";
    this._prevD = d;
    this._lastDistances = d;
    this._lastCurls = curls;
    this._lastMode = mode;

    return {
      pressed: [...this.pressed],
      events,
      distances: d,
      curls,
      suppressed: [...this.suppressed],
      pending: this._pendingLane,
      mode,
    };
  }
}
