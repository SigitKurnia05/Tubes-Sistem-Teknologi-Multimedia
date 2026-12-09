/**
 * @file Deteksi pinch 4 jari berbasis 3D (worldLandmarks + image 3D), jarak bantalan distal,
 * disambiguasi kelengkungan/gerak jari, hysteresis adaptif, dan smart suppression.
 * PIC: Anggota 1.
 *
 * Perbaikan utama hasil audit landmark jari tengah & manis:
 *   1. Fusi jarak 3D (worldLandmarks + landmarks.z) agar jari tetangga yang overlap di proyeksi 2D
 *      tidak tertukar dan kemiringan tangan tidak memperbesar d_norm (foreshortening).
 *   2. Jarak titik-ke-segmen bantalan distal (TIP -> 35% DIP) untuk menangkap kontak pad-to-pad
 *      alami pada jari tengah (terpanjang) & jari manis tanpa memperbesar false-positive.
 *   3. Skor pemenang berbasis jarak absolut 3D + bonus curl & kecepatan menutup (tanpa membagi
 *      dengan pressThreshold yang sebelumnya memihak jari manis dibanding jari tengah).
 *   4. Hysteresis adaptif + pemulihan suppression cerdas agar transisi cepat Tengah <-> Manis
 *      dan ketukan berulang tidak mati/miss.
 *   5. Konfirmasi ambiguitas maks. 1 frame hanya saat 2 jari bersebelahan bersaing tipis di tepi ambang.
 */
import {
  LANE_FINGER_DIPS,
  LANE_FINGER_TIPS,
  LM,
  distPointToDistalPad3D,
  distPointToDistalPad3DNorm,
  fingerCurl3D,
  fingerCurl3DNorm,
  robustPalmSize3D,
  robustPalmSize3DNorm,
} from "./geometry.js";

const DISTAL_PAD_RATIO = 0.35;
const IMG_Z_WEIGHT = 0.55;
const WORLD_FUSION_WEIGHT = 0.6;
const ADAPTIVE_RELEASE_MARGIN = 0.015;
const ADAPTIVE_RELEASE_LIFT = 0.11;
const SUPPRESS_CLEAR_MARGIN = 0.04;
const SUPPRESS_RECLOSE_DROP = 0.05;
const SUPPRESS_STEADY_HOLD_FRAMES = 2;
const CLEAR_CONTACT_RATIO = 0.82;
const NEIGHBOR_AMBIGUITY_PAD = 0.06;
const SCORE_LEAD_MARGIN = 0.04;
const CURL_SCORE_WEIGHT = 0.055;
const CLOSING_SCORE_WEIGHT = 0.18;
const MAX_CLOSING_DELTA = 0.2;
const MAX_MISSING_FRAMES = 2;

/**
 * @typedef {Object} PinchResult
 * @property {boolean[]} pressed Status tekan tiap jalur (0..3) setelah frame ini.
 * @property {number[]} events Jalur yang BARU ditekan pada frame ini (rising edge).
 * @property {number[] | null} distances d_norm 3D tiap jari, null jika tangan tidak terdeteksi.
 * @property {number[] | null} [curls] Kelengkungan (0..1) tiap jari untuk diagnostik debug.
 * @property {boolean[]} [suppressed] Status jari tertahan oleh closest-finger lock.
 * @property {number} [pending] Jalur yang sedang menunggu konfirmasi ambiguitas 1 frame (-1 jika tidak ada).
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
    /** Penghitung frame kontak stabil pada jari suppressed setelah jari lain benar-benar terbuka. */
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

    const palmImg = robustPalmSize3DNorm(lm, this.aspect, IMG_Z_WEIGHT);
    if (palmImg < 1e-6) {
      return {
        pressed: [...this.pressed],
        events: [],
        distances: this._lastDistances ? [...this._lastDistances] : null,
        curls: this._lastCurls ? [...this._lastCurls] : null,
        suppressed: [...this.suppressed],
        pending: this._pendingLane,
        mode: this._lastMode,
      };
    }
    this._missingFrames = 0;

    // 1) Hitung jarak 3D bantalan distal ke ujung ibu jari & kelengkungan (curl) tiap jari.
    const thumbImg = lm[LM.THUMB_TIP];
    const dImg = [0, 1, 2, 3].map(
      (i) =>
        distPointToDistalPad3DNorm(
          thumbImg,
          lm[LANE_FINGER_TIPS[i]],
          lm[LANE_FINGER_DIPS[i]],
          this.aspect,
          IMG_Z_WEIGHT,
          DISTAL_PAD_RATIO,
        ) / palmImg,
    );

    const palmWorld = worldLm ? robustPalmSize3D(worldLm) : 0;
    const hasWorld = palmWorld >= 1e-4;
    /** @type {number[]} */
    let d;
    /** @type {number[]} */
    let curls;
    if (hasWorld) {
      const thumbW = worldLm[LM.THUMB_TIP];
      d = [0, 1, 2, 3].map((i) => {
        const dWorld =
          distPointToDistalPad3D(
            thumbW,
            worldLm[LANE_FINGER_TIPS[i]],
            worldLm[LANE_FINGER_DIPS[i]],
            DISTAL_PAD_RATIO,
          ) / palmWorld;
        return WORLD_FUSION_WEIGHT * dWorld + (1 - WORLD_FUSION_WEIGHT) * dImg[i];
      });
      curls = [0, 1, 2, 3].map((i) => fingerCurl3D(worldLm, i));
    } else {
      d = dImg;
      curls = [0, 1, 2, 3].map((i) => fingerCurl3DNorm(lm, i, this.aspect, IMG_Z_WEIGHT));
    }

    const closing = [0, 1, 2, 3].map((i) => (this._prevD ? Math.max(0, this._prevD[i] - d[i]) : 0));
    // Skor pemenang (lebih kecil = lebih kuat menjepit): jarak 3D absolut + tie-breaker curl & gerak menutup.
    const scores = [0, 1, 2, 3].map(
      (i) => d[i] - CURL_SCORE_WEIGHT * curls[i] - CLOSING_SCORE_WEIGHT * Math.min(MAX_CLOSING_DELTA, closing[i]),
    );

    // 2) Hysteresis adaptif untuk jari yang sedang ditekan:
    //    lepas jika melewati ambang maksimum ATAU sudah terangkat jelas dari titik kontak terdalamnya.
    for (let i = 0; i < 4; i++) {
      if (!this.pressed[i]) continue;
      this._minD[i] = Math.min(this._minD[i], d[i]);
      const absRelease = d[i] > this.press[i] + this.releaseGap;
      const adaptiveRelease =
        d[i] > this.press[i] + ADAPTIVE_RELEASE_MARGIN && d[i] > this._minD[i] + ADAPTIVE_RELEASE_LIFT;
      if (absRelease || adaptiveRelease) {
        this.pressed[i] = false;
        this._minD[i] = Infinity;
      }
    }

    // 3) Pemulihan suppression cerdas (mencegah deadlock Tengah <-> Manis tanpa release-bounce):
    const anyPressed = this.pressed.some(Boolean);
    for (let i = 0; i < 4; i++) {
      if (!this.suppressed[i]) continue;
      this._suppressedMaxD[i] = Math.max(this._suppressedMaxD[i], d[i]);
      const openedClear = d[i] > this.press[i] + SUPPRESS_CLEAR_MARGIN;
      const activelyReclosing =
        !anyPressed &&
        this._suppressedMaxD[i] - d[i] >= SUPPRESS_RECLOSE_DROP &&
        d[i] < this.press[i] * 0.88;

      let steadyTransferred = false;
      if (
        !anyPressed &&
        d[i] < this.press[i] * 0.75 &&
        (!this._prevD || d[i] <= this._prevD[i] + 0.01) &&
        [0, 1, 2, 3].every((j) => j === i || d[j] > this.press[j] + 0.08)
      ) {
        this._suppressedHold[i]++;
        steadyTransferred = this._suppressedHold[i] >= SUPPRESS_STEADY_HOLD_FRAMES;
      } else {
        this._suppressedHold[i] = 0;
      }

      if (openedClear || activelyReclosing || steadyTransferred) {
        this.suppressed[i] = false;
        this._suppressedMaxD[i] = 0;
        this._suppressedHold[i] = 0;
      }
    }

    // 4) Kandidat tekan baru: jari bebas yang jaraknya di bawah ambang tekan.
    const candidates = [];
    for (let i = 0; i < 4; i++) {
      if (!this.pressed[i] && !this.suppressed[i] && d[i] < this.press[i]) candidates.push(i);
    }

    const events = [];
    if (candidates.length === 0) {
      this._pendingLane = -1;
      this._pendingFrames = 0;
    } else {
      // Pilih kandidat dengan skor 3D terbaik (tidak membagi d/press agar tidak memihak jari manis).
      const winner = candidates.reduce((best, i) => (scores[i] < scores[best] ? i : best));

      // Transfer mulus saat perpindahan cepat (mis. Tengah mulai membuka sementara Manis sudah menempel kuat).
      for (let j = 0; j < 4; j++) {
        if (
          this.pressed[j] &&
          d[j] > this._minD[j] + 0.08 &&
          d[j] > d[winner] + 0.06 &&
          d[winner] < this.press[winner] * 0.85
        ) {
          this.pressed[j] = false;
          this._minD[j] = Infinity;
        }
      }

      // Jika ada jari lain yang masih benar-benar menempel lebih dekat, kandidat ini kemungkinan ikut tertarik.
      const blockedByPressed = this.pressed.some((p, j) => p && d[j] <= d[winner] + 0.04);
      if (blockedByPressed) {
        for (const i of candidates) {
          this.suppressed[i] = true;
          this._suppressedMaxD[i] = d[i];
          this._suppressedHold[i] = 0;
        }
        this._pendingLane = -1;
        this._pendingFrames = 0;
      } else {
        // Konfirmasi ambiguitas maks. 1 frame: hanya menahan bila jari tetangga juga sangat dekat
        // di batas luar ambang dan skor keduanya bersaing tipis (mencegah Tengah <-> Manis tertukar di frame awal).
        let ambiguous = false;
        for (const adj of [winner - 1, winner + 1]) {
          if (adj < 0 || adj > 3 || this.pressed[adj] || this.suppressed[adj]) continue;
          if (d[adj] <= this.press[adj] + NEIGHBOR_AMBIGUITY_PAD) {
            const notDeepEnough = d[winner] >= this.press[winner] * CLEAR_CONTACT_RATIO;
            const tightRace = scores[adj] - scores[winner] < SCORE_LEAD_MARGIN;
            if (notDeepEnough || tightRace) {
              ambiguous = true;
              break;
            }
          }
        }

        if (ambiguous && this._pendingFrames < 1) {
          this._pendingLane = winner;
          this._pendingFrames = 1;
        } else {
          this._pendingLane = -1;
          this._pendingFrames = 0;
          for (const i of candidates) {
            if (i === winner) {
              this.pressed[i] = true;
              this._minD[i] = d[i];
              events.push(i);
            } else {
              this.suppressed[i] = true;
              this._suppressedMaxD[i] = d[i];
              this._suppressedHold[i] = 0;
            }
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
