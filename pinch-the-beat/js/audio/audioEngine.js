/**
 * @file Mesin audio: BGM, jam lagu (song clock), SFX mixer, efek echo Fever,
 * dan jalur keluaran untuk perekaman.
 * PIC: Anggota 3.
 *
 * Graf Web Audio:
 *   BGM source -> bgmGain -> analyser -> master -> speaker
 *                                          \-> recordDest (MediaStream untuk Recorder)
 *   SFX source -> sfxBus -> master
 *                    \-> delay <-> feedback  -> echoWet -> master   (echo aktif saat Fever)
 */
import { synthBgmBuffer, synthSfxBuffer } from "./synth.js";

export class AudioEngine {
  constructor() {
    /** @type {AudioContext | null} */
    this.ctx = null;
    /** @type {AudioBuffer | null} */
    this.bgmBuffer = null;
    /** @type {Record<string, AudioBuffer>} */
    this.sfx = {};
    /** Waktu AudioContext saat detik ke-0 lagu dimulai. */
    this.songStartCtxTime = null;
    this._bgmSource = null;
    /** true jika BGM asli gagal dimuat dan diganti musik sintetis. */
    this.usingFallbackBgm = false;
  }

  /**
   * Buat AudioContext. WAJIB dipanggil langsung di dalam event klik pengguna,
   * karena kebijakan autoplay browser memblokir audio yang dimulai tanpa interaksi.
   */
  createContext() {
    this.ctx = new AudioContext({ latencyHint: "interactive" });
    this.ctx.resume();
    const ctx = this.ctx;

    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.recordDest = ctx.createMediaStreamDestination();
    this.master.connect(this.recordDest);

    this.bgmGain = ctx.createGain();
    this.bgmGain.gain.value = 0.8;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.5;
    this.bgmGain.connect(this.analyser);
    this.analyser.connect(this.master);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.9;
    this.sfxBus.connect(this.master);

    // Echo (feedback delay) untuk SFX, hanya terdengar saat Fever (echoWet > 0).
    this.delay = ctx.createDelay(1.0);
    this.delay.delayTime.value = 0.18;
    this.feedback = ctx.createGain();
    this.feedback.gain.value = 0.45;
    this.echoWet = ctx.createGain();
    this.echoWet.gain.value = 0;
    this.sfxBus.connect(this.delay);
    this.delay.connect(this.feedback);
    this.feedback.connect(this.delay);
    this.delay.connect(this.echoWet);
    this.echoWet.connect(this.master);
  }

  /**
   * Muat BGM (dan SFX opsional jika URL diberikan). Jika BGM belum ada, dibuat musik sintetis agar app tetap bisa diuji.
   * @param {{bgmUrl:string, hitUrl?:string, missUrl?:string, notes:{time:number,lane:number}[]}} opts
   * @returns {Promise<void>}
   */
  async loadAssets({ bgmUrl, hitUrl, missUrl, notes }) {
    const [bgm, hit, miss] = await Promise.all([
      this._loadBuffer(bgmUrl),
      hitUrl ? this._loadBuffer(hitUrl) : Promise.resolve(null),
      missUrl ? this._loadBuffer(missUrl) : Promise.resolve(null),
    ]);
    this.usingFallbackBgm = !bgm;
    this.bgmBuffer = bgm ?? (await synthBgmBuffer(this.ctx.sampleRate, notes));
    if (hitUrl) this.sfx.hit = hit ?? synthSfxBuffer(this.ctx, "hit");
    if (missUrl) this.sfx.miss = miss ?? synthSfxBuffer(this.ctx, "miss");
  }

  /**
   * Ambil dan decode file audio.
   * @param {string} url
   * @returns {Promise<AudioBuffer | null>} null jika file tidak ada / gagal decode.
   */
  async _loadBuffer(url) {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      return await this.ctx.decodeAudioData(await res.arrayBuffer());
    } catch {
      return null;
    }
  }

  /** Durasi lagu (detik). */
  get duration() {
    return this.bgmBuffer?.duration ?? 0;
  }

  /** Stream audio campuran (BGM + SFX) untuk direkam bersama video canvas. */
  get recordStream() {
    return this.recordDest.stream;
  }

  /**
   * Jadwalkan lagu mulai setelah `delaySec` detik (dipakai sebagai hitung mundur).
   * Selama hitung mundur, getSongTime() bernilai negatif.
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

  /** Hentikan BGM jika sedang diputar. */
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
  }

  /**
   * Posisi lagu yang SEDANG TERDENGAR (detik), berbasis jam audio — bukan FPS kamera.
   * outputLatency dikurangkan karena suara baru keluar speaker beberapa ms setelah dijadwalkan.
   * @returns {number}
   */
  getSongTime() {
    if (this.songStartCtxTime === null) return 0;
    const latency = this.ctx.outputLatency || this.ctx.baseLatency || 0;
    return this.ctx.currentTime - this.songStartCtxTime - latency;
  }

  /**
   * Putar efek suara.
   * @param {"hit"|"miss"} name
   */
  playSfx(name) {
    const buffer = this.sfx[name];
    if (!buffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.sfxBus);
    src.start();
  }

  /**
   * Nyalakan/matikan echo pada SFX (efek audio Fever Mode). Transisi halus 50 ms.
   * @param {boolean} on
   */
  setEcho(on) {
    this.echoWet.gain.setTargetAtTime(on ? 0.6 : 0, this.ctx.currentTime, 0.05);
  }
}
