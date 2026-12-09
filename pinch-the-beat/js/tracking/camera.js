/**
 * @file Modul capture: membuka webcam dan melaporkan waktu tangkap tiap frame.
 * PIC: Anggota 1.
 */

/**
 * Buka webcam depan dan sambungkan ke elemen <video>.
 * Hanya video yang diminta (tanpa mikrofon), sesuai arahan dosen.
 * @param {HTMLVideoElement} video Elemen video tujuan (harus muted + playsinline).
 * @param {{width:number, height:number}} size Resolusi yang diinginkan (ideal, bukan wajib).
 * @returns {Promise<MediaStream>} Stream kamera yang aktif.
 * @throws {Error} Jika browser tidak mendukung getUserMedia atau izin ditolak.
 */
export async function openCamera(video, { width, height }) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Browser tidak mendukung akses kamera (getUserMedia). Gunakan Chrome/Edge/Firefox terbaru via HTTPS.");
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: 60, min: 30 }, facingMode: "user" },
    audio: false,
  });
  video.srcObject = stream;
  await video.play();
  return stream;
}

/**
 * Pelacak metadata frame video. Memakai requestVideoFrameCallback (bila ada) untuk
 * mengetahui kapan frame kamera ditangkap, dipakai untuk mengukur latensi gerakan -> efek.
 */
export class FrameClock {
  /** @param {HTMLVideoElement} video */
  constructor(video) {
    this.video = video;
    /** Waktu tangkap frame terakhir dalam basis performance.now() (ms), atau null. */
    this.lastCaptureTime = null;
    this._lastVideoTime = -1;
    if ("requestVideoFrameCallback" in HTMLVideoElement.prototype) {
      const onFrame = (_now, meta) => {
        // captureTime tersedia di Chrome untuk sumber kamera; jika tidak ada pakai waktu callback.
        this.lastCaptureTime = meta.captureTime ?? _now;
        video.requestVideoFrameCallback(onFrame);
      };
      video.requestVideoFrameCallback(onFrame);
    }
  }

  /**
   * Cek apakah ada frame kamera baru sejak pemanggilan sebelumnya.
   * Mencegah MediaPipe memproses frame yang sama dua kali saat render > FPS kamera.
   * @returns {boolean}
   */
  hasNewFrame() {
    const t = this.video.currentTime;
    if (this.video.readyState < 2 || t === this._lastVideoTime) return false;
    this._lastVideoTime = t;
    return true;
  }
}
