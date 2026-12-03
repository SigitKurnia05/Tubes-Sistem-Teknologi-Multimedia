/**
 * @file Pengukur performa: FPS render dan latensi gerakan -> efek tampil.
 * Angka di sini dipakai untuk tabel FPS & latensi di README dan laporan.
 *
 * Definisi latensi: waktu dari frame kamera ditangkap (captureTime dari
 * requestVideoFrameCallback) sampai canvas selesai digambar dengan hasil deteksi frame itu.
 */

export class PerfMonitor {
  constructor() {
    this.fps = 0;
    this.latencyMs = 0;
    this._lastTick = null;
    /** Sampel mentah untuk statistik akhir sesi. */
    this.fpsSamples = [];
    this.latencySamples = [];
    /** Latensi khusus frame yang memicu pinch (gerakan -> efek hit). */
    this.pinchLatencySamples = [];
  }

  /**
   * Panggil sekali per frame render.
   * @param {number} nowMs
   */
  tick(nowMs) {
    if (this._lastTick !== null) {
      const dt = nowMs - this._lastTick;
      if (dt > 0) {
        const inst = 1000 / dt;
        this.fps = this.fps ? 0.9 * this.fps + 0.1 * inst : inst;
        this.fpsSamples.push(inst);
      }
    }
    this._lastTick = nowMs;
  }

  /**
   * Catat latensi satu frame terdeteksi.
   * @param {number} ms
   * @param {boolean} hadPinch true jika frame itu memicu pinch.
   */
  addLatency(ms, hadPinch) {
    if (!(ms >= 0 && ms < 2000)) return; // buang nilai tidak valid
    this.latencyMs = this.latencyMs ? 0.9 * this.latencyMs + 0.1 * ms : ms;
    this.latencySamples.push(ms);
    if (hadPinch) this.pinchLatencySamples.push(ms);
  }

  /** Kosongkan sampel (mis. di awal tiap permainan). */
  resetSamples() {
    this.fpsSamples = [];
    this.latencySamples = [];
    this.pinchLatencySamples = [];
  }

  /**
   * Ringkasan statistik sesi.
   * @returns {{fpsAvg:number, fpsMin:number, latAvg:number, latP95:number, pinchLatAvg:number, frames:number}}
   */
  summary() {
    const avg = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
    const pct = (a, p) => {
      if (!a.length) return 0;
      const s = [...a].sort((x, y) => x - y);
      return s[Math.min(s.length - 1, Math.floor(p * s.length))];
    };
    return {
      fpsAvg: avg(this.fpsSamples),
      fpsMin: pct(this.fpsSamples, 0.05), // persentil 5% = "FPS terendah" yang wajar
      latAvg: avg(this.latencySamples),
      latP95: pct(this.latencySamples, 0.95),
      pinchLatAvg: avg(this.pinchLatencySamples),
      frames: this.latencySamples.length,
    };
  }
}
