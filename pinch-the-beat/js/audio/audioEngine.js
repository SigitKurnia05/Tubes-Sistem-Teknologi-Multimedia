/**
 * @file Mesin audio: BGM, jam lagu (song clock), efek echo Fever,
 * dan jalur keluaran untuk perekaman.
 * PIC: Anggota 3.
 *
 * Graf Web Audio:
 *   BGM source -> bgmGain -> analyser -> master -> speaker
 *                    |                      \-> recordDest (MediaStream untuk Recorder)
 *                    \-> delay <-> feedback -> echoWet -> master   (echo hanya terdengar saat Fever)
 */
import { synthBgmBuffer } from "./synth.js";

export class AudioEngine {
  /**
   * @param {{echoDelaySec:number, gain?:number}} opts Jeda echo Fever (detik), sebaiknya kelipatan ketukan lagu.
   */
  constructor({ echoDelaySec, gain = 1 }) {
    this.echoDelaySec = echoDelaySec;
    this.bgmGainScale = Number.isFinite(gain) && gain > 0 ? gain : 1;
    this.masterVolume = 1;
    /** @type {Map<string, AudioBuffer>} cache AudioBuffer ter-decode per URL */
    this._bufferCache = new Map();
    /** @type {AudioContext | null} */
    this.ctx = null;
    /** @type {AudioBuffer | null} */
    this.bgmBuffer = null;
    /** Waktu AudioContext saat detik ke-0 lagu dimulai. */
    this.songStartCtxTime = null;
    this._bgmSource = null;
    this._paused = false;
    this._pausedSongTime = 0;
    /** true jika BGM asli gagal dimuat dan diganti musik sintetis. */
    this.usingFallbackBgm = false;
  }

  /**
   * Buat AudioContext dan graf audio. WAJIB dipanggil langsung di dalam event klik pengguna,
   * karena kebijakan autoplay browser memblokir audio yang dimulai tanpa interaksi.
   */
  createContext() {
    const ctx = new AudioContext({ latencyHint: "interactive" });
    this.ctx = ctx;
    ctx.resume();

    this.master = ctx.createGain();
    this.master.gain.value = this.masterVolume;
    this.master.connect(ctx.destination);
    this.recordDest = ctx.createMediaStreamDestination();
    this.master.connect(this.recordDest);

    this.bgmGain = ctx.createGain();
    this.bgmGain.gain.value = 0.8 * this.bgmGainScale;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.5;
    this.bgmGain.connect(this.analyser);
    this.analyser.connect(this.master);

    // Echo (feedback delay) pada BGM. echoWet = 0 di luar Fever sehingga tidak terdengar.
    // Nilai feedback 0,20 dan wet 0,25 dipilih agar gaung berhenti di 4 lapis:
    // dengan feedback 0,35 ada 6 lapis dan lapis pertama hanya 7 dB di bawah suara
    // asli, sehingga pada lagu bertempo cepat/padat gema tidak saling menabrak.
    this.delay = ctx.createDelay(2.0);
    this.delay.delayTime.value = this.echoDelaySec;
    this.feedback = ctx.createGain();
    this.feedback.gain.value = 0.20;
    this.echoWet = ctx.createGain();
    this.echoWet.gain.value = 0;
    this.bgmGain.connect(this.delay);
    this.delay.connect(this.feedback);
    this.feedback.connect(this.delay);
    this.delay.connect(this.echoWet);
    this.echoWet.connect(this.master);
  }

  /**
   * Muat BGM. Jika file tidak ada, dibuat musik sintetis dari beatmap agar app tetap bisa diuji.
   * @param {{bgmUrl:string, notes:{time:number,lane:number}[]}} opts
   * @returns {Promise<void>}
   */
  async loadAssets({ bgmUrl, notes }) {
    const bgm = await this._loadBuffer(bgmUrl);
    this.usingFallbackBgm = !bgm;
    this.bgmBuffer = bgm ?? (await synthBgmBuffer(this.ctx.sampleRate, notes));
  }

  /**
   * Ambil dan decode file audio (dengan cache per URL agar ganti lagu tidak mengunduh ulang).
   * @param {string} url
   * @returns {Promise<AudioBuffer | null>} null jika file tidak ada / gagal decode.
   */
  async _loadBuffer(url) {
    if (this._bufferCache.has(url)) return this._bufferCache.get(url);
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const decoded = await this.ctx.decodeAudioData(await res.arrayBuffer());
      this._bufferCache.set(url, decoded);
      return decoded;
    } catch {
      return null;
    }
  }

  /** Durasi lagu (detik). */
  get duration() {
    return this.bgmBuffer?.duration ?? 0;
  }

  /** Stream audio keluaran (BGM + echo) untuk direkam bersama video canvas. */
  get recordStream() {
    return this.recordDest.stream;
  }

  /**
   * Putar lagu dari awal setelah `delaySec` detik (dipakai sebagai hitung mundur).
   * Selama hitung mundur, getSongTime() bernilai negatif. Lagu yang sedang berjalan dihentikan dulu,
   * sehingga fungsi ini juga dipakai untuk "mulai ulang".
   * @param {number} delaySec
   */
  startSong(delaySec) {
    this.stopSong();
    const src = this.ctx.createBufferSource();
    src.buffer = this.bgmBuffer;
    src.connect(this.bgmGain);
    const startAt = this.ctx.currentTime + delaySec;
    src.start(startAt);
    this._bgmSource = src;
    this.songStartCtxTime = startAt;
  }

  /** @returns {boolean} true jika lagu sedang dijeda. */
  get isPaused() {
    return this._paused;
  }

  /**
   * Jeda pemutaran BGM dan bekukan jam lagu pada posisi saat ini.
   * @returns {boolean}
   */
  pauseSong() {
    if (this._paused || this.songStartCtxTime === null) return false;
    this._pausedSongTime = this.getSongTime();
    this._paused = true;
    if (this._bgmSource) {
      try {
        this._bgmSource.stop();
      } catch {
        /* sudah berhenti */
      }
      this._bgmSource.disconnect();
      this._bgmSource = null;
    }
    this.setEcho(false);
    return true;
  }

  /**
   * Lanjutkan pemutaran BGM tepat dari posisi saat dijeda.
   * @returns {boolean}
   */
  resumeSong() {
    if (!this._paused || !this.bgmBuffer || !this.ctx) return false;
    this.ctx.resume();
    if (this._pausedSongTime < this.bgmBuffer.duration) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.bgmBuffer;
      src.connect(this.bgmGain);
      if (this._pausedSongTime < 0) {
        src.start(this.ctx.currentTime + (-this._pausedSongTime));
      } else {
        src.start(this.ctx.currentTime, this._pausedSongTime);
      }
      this._bgmSource = src;
    } else {
      this._bgmSource = null;
    }
    this.songStartCtxTime = this.ctx.currentTime - this._pausedSongTime;
    this._paused = false;
    return true;
  }

  /** Hentikan BGM (jika ada) dan reset jam lagu. */
  stopSong() {
    if (this._bgmSource) {
      try {
        this._bgmSource.stop();
      } catch {
        /* sudah berhenti */
      }
      this._bgmSource.disconnect();
      this._bgmSource = null;
    }
    this.songStartCtxTime = null;
    this._paused = false;
    this._pausedSongTime = 0;
    this.setEcho(false);
  }

  /**
   * Posisi lagu yang SEDANG TERDENGAR (detik), berbasis jam audio, bukan FPS kamera.
   * outputLatency dikurangkan karena suara baru keluar speaker beberapa ms setelah dijadwalkan.
   * @returns {number} 0 jika lagu tidak sedang dijadwalkan.
   */
  getSongTime() {
    if (this._paused) return this._pausedSongTime;
    if (this.songStartCtxTime === null) return 0;
    const latency = this.ctx.outputLatency || this.ctx.baseLatency || 0;
    return this.ctx.currentTime - this.songStartCtxTime - latency;
  }

  /**
   * Nyalakan/matikan echo pada lagu (efek audio Fever Mode). Transisi halus ±50 ms.
   * @param {boolean} on
   */
  setEcho(on) {
    this.echoWet.gain.setTargetAtTime(on ? 0.25 : 0, this.ctx.currentTime, 0.05);
  }

  /**
   * Ubah jeda echo Fever agar tetap sinkron dengan BPM lagu yang dipilih.
   * @param {number} delaySec
   */
  setEchoDelay(delaySec) {
    this.echoDelaySec = delaySec;
    if (this.delay && this.ctx) {
      this.delay.delayTime.setValueAtTime(delaySec, this.ctx.currentTime);
    }
  }

  /**
   * Sesuaikan penguatan volume BGM (pengali dari level dasar 0.8) agar loudness antar lagu setara.
   * @param {number} [scale=1]
   */
  setBgmGain(scale = 1) {
    this.bgmGainScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setValueAtTime(0.8 * this.bgmGainScale, this.ctx.currentTime);
    }
  }

  /**
   * Atur volume master keluaran speaker/rekaman (0..1) tanpa memengaruhi sensitivitas BeatAnalyzer.
   * @param {number} vol
   */
  setMasterVolume(vol) {
    const v = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 1));
    this.masterVolume = v;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
    }
  }
}
