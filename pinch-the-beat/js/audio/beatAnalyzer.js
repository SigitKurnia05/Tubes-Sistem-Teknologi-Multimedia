/**
 * @file Analisis energi beat BGM: FFT pita piano (130–400 Hz) + RMS + EMA,
 * plus deteksi onset (ketukan) sederhana. Hasilnya menggerakkan efek "Beat Pulse".
 * PIC: Anggota 3.
 */

/**
 * @typedef {Object} BeatInfo
 * @property {number} energy Energi terhaluskan 0..1.
 * @property {boolean} isBeat true pada frame terdeteksi ketukan (onset).
 */

export class BeatAnalyzer {
  /**
   * @param {AnalyserNode} analyser Node analyser yang menerima sinyal BGM.
   * @param {{lowHz:number, highHz:number, emaAlpha:number}} opts
   */
  constructor(analyser, { lowHz, highHz, emaAlpha }) {
    this.analyser = analyser;
    this.emaAlpha = emaAlpha;
    this.freqData = new Uint8Array(analyser.frequencyBinCount);
    this.timeData = new Float32Array(analyser.fftSize);
    const binHz = analyser.context.sampleRate / analyser.fftSize;
    this.lowBin = Math.max(0, Math.floor(lowHz / binHz));
    this.highBin = Math.min(this.freqData.length - 1, Math.ceil(highHz / binHz));
    this.energy = 0;
    /** Rata-rata jangka panjang sebagai acuan onset. */
    this._longAvg = 0;
    this._lastBeatMs = 0;
  }

  /** Reset rata-rata energi saat memulai ulang atau berganti lagu. */
  reset() {
    this.energy = 0;
    this._longAvg = 0;
    this._lastBeatMs = 0;
  }

  /**
   * Hitung energi frame ini.
   * @param {number} nowMs performance.now()
   * @returns {BeatInfo}
   */
  update(nowMs) {
    this.analyser.getByteFrequencyData(this.freqData);
    let sum = 0;
    for (let i = this.lowBin; i <= this.highBin; i++) sum += this.freqData[i];
    const band = sum / ((this.highBin - this.lowBin + 1) * 255);

    this.analyser.getFloatTimeDomainData(this.timeData);
    let sq = 0;
    for (const v of this.timeData) sq += v * v;
    const rms = Math.sqrt(sq / this.timeData.length);

    // Gabungan: pita piano dominan, RMS sebagai penguat keseluruhan volume.
    const raw = Math.min(1, 0.7 * band + 0.3 * Math.min(1, rms * 3));
    // EMA: energy = a*raw + (1-a)*energy  -> menghaluskan kedip berlebihan.
    this.energy = this.emaAlpha * raw + (1 - this.emaAlpha) * this.energy;
    this._longAvg = 0.02 * raw + 0.98 * this._longAvg;

    // Onset: lonjakan di atas rata-rata jangka panjang, dengan jeda minimum 150 ms.
    const isBeat = raw > this._longAvg * 1.35 && raw > 0.08 && nowMs - this._lastBeatMs > 150;
    if (isBeat) this._lastBeatMs = nowMs;
    return { energy: this.energy, isBeat };
  }
}
