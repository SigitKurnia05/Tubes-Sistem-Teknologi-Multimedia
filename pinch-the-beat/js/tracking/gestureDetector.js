/**
 * @file Deteksi gestur "telapak terbuka" (open palm) yang ditahan sebentar.
 * Dipakai untuk: mulai permainan, mengaktifkan Fever Mode, dan main lagi.
 * PIC: Anggota 1.
 */
import { FINGER_TIP_PIP, LM, dist2D, dist3D } from "./geometry.js";

/**
 * @typedef {Object} PalmState
 * @property {boolean} open Telapak sedang terbuka pada frame ini.
 * @property {number} progress 0..1 progres menahan gestur (untuk indikator di layar).
 * @property {boolean} triggered true hanya pada frame ketika gestur selesai ditahan.
 */

export class PalmGestureDetector {
  /**
   * @param {Object} opts
   * @param {number} opts.holdSec Lama gestur harus ditahan.
   * @param {number} opts.aspect Lebar / tinggi frame.
   */
  constructor({ holdSec, aspect }) {
    this.holdSec = holdSec;
    this.aspect = aspect;
    this._holdStart = null;
    this._fired = false;
  }

  /**
   * Telapak dianggap terbuka jika keempat jari lurus (ujung lebih jauh dari pergelangan
   * daripada sendi PIP) dan tidak ada jari yang sedang dekat ke ibu jari.
   * Memakai `worldLandmarks` 3D jika tersedia agar tetap akurat saat telapak miring ke kamera.
   * @param {Array<{x:number,y:number,z?:number}>} lm
   * @param {number[]} distances d_norm dari PinchDetector.
   * @param {Array<{x:number,y:number,z?:number}> | null} [worldLm=null]
   * @returns {boolean}
   */
  isOpenPalm(lm, distances, worldLm = null) {
    const fingersStraight = worldLm
      ? FINGER_TIP_PIP.every(
          ([tip, pip]) => dist3D(worldLm[tip], worldLm[LM.WRIST]) > dist3D(worldLm[pip], worldLm[LM.WRIST]) * 1.1,
        )
      : FINGER_TIP_PIP.every(
          ([tip, pip]) => dist2D(lm[tip], lm[LM.WRIST], this.aspect) > dist2D(lm[pip], lm[LM.WRIST], this.aspect) * 1.1,
        );
    const thumbAway = Math.min(...distances) > 0.48;
    return fingersStraight && thumbAway;
  }

  /**
   * @param {Array<{x:number,y:number,z?:number}> | null} lm
   * @param {number[] | null} distances
   * @param {number} nowSec Waktu sekarang (detik).
   * @param {Array<{x:number,y:number,z?:number}> | null} [worldLm=null]
   * @returns {PalmState}
   */
  update(lm, distances, nowSec, worldLm = null) {
    const open = !!lm && !!distances && this.isOpenPalm(lm, distances, worldLm);
    if (!open) {
      this._holdStart = null;
      this._fired = false; // harus ditutup dulu sebelum bisa memicu lagi
      return { open: false, progress: 0, triggered: false };
    }
    this._holdStart ??= nowSec;
    const progress = Math.min(1, (nowSec - this._holdStart) / this.holdSec);
    const triggered = progress >= 1 && !this._fired;
    if (triggered) this._fired = true;
    return { open: true, progress: this._fired && !triggered ? 1 : progress, triggered };
  }
}
