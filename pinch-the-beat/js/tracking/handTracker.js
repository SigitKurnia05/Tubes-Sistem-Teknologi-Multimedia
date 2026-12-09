/**
 * @file Modul landmark: wrapper MediaPipe Hand Landmarker (21 titik tangan).
 * PIC: Anggota 1.
 */
import { CONFIG } from "../config.js";

/**
 * @typedef {{x:number, y:number, z:number}} Landmark
 * Koordinat ternormalisasi 0..1 terhadap lebar/tinggi frame, SUDAH di-mirror (x = 1 - x)
 * sehingga cocok dengan tampilan kamera seperti cermin.
 */

export class HandTracker {
  constructor() {
    /** @type {any} instance HandLandmarker MediaPipe */
    this.landmarker = null;
    /** Delegate yang akhirnya dipakai ("GPU" atau "CPU"), untuk ditampilkan di laporan. */
    this.delegate = null;
    /** @type {Landmark[] | null} 21 landmark 3D dalam meter (MediaPipe worldLandmarks). */
    this.worldLandmarks = null;
    /** Timestamp terakhir yang dikirim ke MediaPipe agar selalu monoton naik. */
    this._lastTimestamp = -1;
  }

  /**
   * Muat library MediaPipe dari CDN dan model hand_landmarker.task.
   * Mencoba GPU dulu; jika gagal (driver/WebGL tidak ada) jatuh ke CPU.
   * @returns {Promise<void>}
   */
  async init() {
    const { FilesetResolver, HandLandmarker } = await import(CONFIG.MEDIAPIPE_BUNDLE_URL);
    const fileset = await FilesetResolver.forVisionTasks(CONFIG.MEDIAPIPE_WASM_URL);
    for (const delegate of ["GPU", "CPU"]) {
      try {
        this.landmarker = await HandLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: CONFIG.HAND_MODEL_URL, delegate },
          runningMode: "VIDEO",
          numHands: 1,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.45,
          minTrackingConfidence: 0.45,
        });
        this.delegate = delegate;
        this._lastTimestamp = -1;
        return;
      } catch (err) {
        console.warn(`HandLandmarker gagal dengan delegate ${delegate}:`, err);
      }
    }
    throw new Error("Gagal memuat MediaPipe Hand Landmarker.");
  }

  /**
   * Deteksi 21 landmark tangan pada frame video saat ini.
   * @param {HTMLVideoElement} video Sumber frame.
   * @param {number} timestampMs Timestamp monoton naik (performance.now()).
   * @returns {Landmark[] | null} 21 landmark yang sudah di-mirror, atau null bila tidak ada tangan.
   */
  detect(video, timestampMs) {
    if (!this.landmarker) return null;
    const ts = Math.max(Math.round(timestampMs), this._lastTimestamp + 1);
    this._lastTimestamp = ts;
    const result = this.landmarker.detectForVideo(video, ts);
    const hand = result.landmarks?.[0];
    if (!hand) {
      this.worldLandmarks = null;
      return null;
    }
    const world = result.worldLandmarks?.[0];
    this.worldLandmarks = world ? world.map((p) => ({ x: -p.x, y: p.y, z: p.z })) : null;
    // Mirror horizontal: tampilan kamera dibalik seperti cermin, jadi koordinat x juga dibalik.
    return hand.map((p) => ({ x: 1 - p.x, y: p.y, z: p.z }));
  }

  /** Lepaskan resource MediaPipe. */
  close() {
    this.landmarker?.close();
    this.landmarker = null;
    this.worldLandmarks = null;
    this._lastTimestamp = -1;
  }
}
