/**
 * @file Deteksi pinch 4 jari: normalisasi jarak, hysteresis, dan closest-finger lock.
 * PIC: Anggota 1.
 *
 * Rumus inti:  d_norm[i] = ||tip_i - thumb_tip|| / ||lm9 - lm0||
 */
import { LANE_FINGER_TIPS, LM, dist2D, palmSize } from "./geometry.js";

/**
 * @typedef {Object} PinchResult
 * @property {boolean[]} pressed Status tekan tiap jalur (0..3) setelah frame ini.
 * @property {number[]} events Jalur yang BARU ditekan pada frame ini (rising edge).
 * @property {number[] | null} distances d_norm tiap jari, null jika tangan tidak terdeteksi.
 */

export class PinchDetector {
  /**
   * @param {Object} opts
   * @param {number[]} opts.pressThresholds Ambang tekan per jari.
   * @param {number} opts.releaseGap Selisih ambang lepas terhadap ambang tekan.
   * @param {number} opts.aspect Lebar / tinggi frame kamera.
   */
  constructor({ pressThresholds, releaseGap, aspect }) {
    this.press = [...pressThresholds];
    this.releaseGap = releaseGap;
    this.aspect = aspect;
    this.pressed = [false, false, false, false];
    /** Jari yang "kalah" closest-finger lock; diabaikan sampai benar-benar dilepas. */
    this.suppressed = [false, false, false, false];
  }

  /** Kembalikan semua jari ke kondisi lepas (mis. saat tangan hilang). */
  reset() {
    this.pressed.fill(false);
    this.suppressed.fill(false);
  }

  /**
   * Proses satu frame landmark.
   * @param {Array<{x:number,y:number}> | null} lm 21 landmark atau null.
   * @returns {PinchResult}
   */
  update(lm) {
    if (!lm) {
      this.reset();
      return { pressed: [...this.pressed], events: [], distances: null };
    }
    const palm = palmSize(lm, this.aspect);
    if (palm < 1e-6) return { pressed: [...this.pressed], events: [], distances: null };

    const thumb = lm[LM.THUMB_TIP];
    const d = LANE_FINGER_TIPS.map((tip) => dist2D(lm[tip], thumb, this.aspect) / palm);

    // 1) Hysteresis: jari baru dianggap lepas jika jaraknya melewati ambang LEPAS (lebih besar
    //    dari ambang tekan). Celah ini mencegah satu jepitan terbaca berkali-kali karena jitter.
    for (let i = 0; i < 4; i++) {
      if ((this.pressed[i] || this.suppressed[i]) && d[i] > this.press[i] + this.releaseGap) {
        this.pressed[i] = false;
        this.suppressed[i] = false;
      }
    }

    // 2) Kandidat tekan baru: jari bebas yang jaraknya di bawah ambang tekan.
    const candidates = [];
    for (let i = 0; i < 4; i++) {
      if (!this.pressed[i] && !this.suppressed[i] && d[i] < this.press[i]) candidates.push(i);
    }

    const events = [];
    if (candidates.length > 0) {
      // 3) Closest-finger lock: pilih kandidat dengan rasio d/ambang terkecil (paling "yakin").
      //    Rasio dipakai karena ambang tiap jari berbeda.
      const winner = candidates.reduce((best, i) => (d[i] / this.press[i] < d[best] / this.press[best] ? i : best));
      // Jika ada jari lain yang SEDANG ditekan dan lebih dekat ke ibu jari, kandidat ini
      // kemungkinan hanya ikut tertarik (mis. jari manis saat menjepit kelingking).
      const closerPressed = this.pressed.some((p, j) => p && d[j] <= d[winner]);
      for (const i of candidates) {
        if (i === winner && !closerPressed) {
          this.pressed[i] = true;
          events.push(i);
        } else {
          this.suppressed[i] = true;
        }
      }
    }

    return { pressed: [...this.pressed], events, distances: d };
  }
}
