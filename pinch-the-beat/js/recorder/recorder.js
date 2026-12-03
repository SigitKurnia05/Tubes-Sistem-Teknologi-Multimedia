/**
 * @file Perekam video bersuara: menggabungkan track video canvas dengan audio
 * keluaran AudioEngine (BGM + echo Fever) lalu menyimpannya sebagai file yang bisa diunduh.
 * PIC: Anggota 3.
 *
 * Sinkron karena keduanya direkam dari sumber live yang sama saat itu juga
 * (canvas yang tampil + keluaran AudioContext), bukan digabung belakangan.
 */

/** Format yang dicoba berurutan; browser memilih yang pertama didukung. */
const MIME_CANDIDATES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
  "video/mp4;codecs=avc1,mp4a",
  "video/mp4",
];

export class Recorder {
  /**
   * @param {HTMLCanvasElement} canvas Canvas hasil filter.
   * @param {MediaStream} audioStream Stream audio dari AudioEngine.recordStream.
   * @param {number} fps
   */
  constructor(canvas, audioStream, fps) {
    this.canvas = canvas;
    this.audioStream = audioStream;
    this.fps = fps;
    this.mimeType = MIME_CANDIDATES.find((m) => window.MediaRecorder?.isTypeSupported(m)) ?? "";
    /** @type {MediaRecorder | null} */
    this._mr = null;
    this._chunks = [];
    this._videoStream = null;
  }

  /** @returns {boolean} */
  get isRecording() {
    return this._mr?.state === "recording";
  }

  /** Mulai merekam. */
  start() {
    if (this.isRecording) return;
    if (!window.MediaRecorder) throw new Error("Browser tidak mendukung MediaRecorder.");
    this._videoStream = this.canvas.captureStream(this.fps);
    const stream = new MediaStream([
      ...this._videoStream.getVideoTracks(),
      ...this.audioStream.getAudioTracks(),
    ]);
    this._chunks = [];
    this._mr = new MediaRecorder(stream, {
      mimeType: this.mimeType || undefined,
      videoBitsPerSecond: 4_000_000,
    });
    this._mr.ondataavailable = (e) => e.data.size > 0 && this._chunks.push(e.data);
    this._mr.start(1000); // potongan tiap 1 detik agar data tidak hilang jika tab ditutup
  }

  /**
   * Hentikan rekaman.
   * @returns {Promise<Blob>} File video hasil rekaman.
   */
  stop() {
    return new Promise((resolve) => {
      if (!this._mr) return resolve(new Blob());
      this._mr.onstop = () => {
        this._videoStream?.getTracks().forEach((t) => t.stop());
        resolve(new Blob(this._chunks, { type: this._mr.mimeType || "video/webm" }));
        this._mr = null;
      };
      this._mr.stop();
    });
  }

  /**
   * Unduh blob sebagai file. Video hanya disimpan di perangkat pengguna (tidak diunggah).
   * @param {Blob} blob
   */
  static download(blob) {
    const ext = blob.type.includes("mp4") ? "mp4" : "webm";
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `pinch-the-beat-${stamp}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  }
}
