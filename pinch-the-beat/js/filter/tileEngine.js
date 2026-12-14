/**
 * @file Logika permainan: beatmap, state UI, hit-window, skor, combo, dan Fever.
 * Semua posisi waktu memakai jam lagu dari AudioEngine, bukan hitungan frame,
 * sehingga tuts tetap sinkron dengan musik walau FPS kamera turun.
 * PIC: Anggota 2.
 */

export const STATE = Object.freeze({
  START: "START_SCREEN",
  COUNTDOWN: "COUNTDOWN",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  RESULT: "RESULT",
});

/**
 * @typedef {Object} Note
 * @property {number} time Detik mulai not dalam lagu.
 * @property {number} duration Lama tahan dalam detik (0 untuk tuts tap biasa).
 * @property {number} holdEnd Detik akhir tahan (time + duration).
 * @property {number} lane Jalur 0..3.
 * @property {"PENDING"|"HOLDING"|"HIT"|"MISS"} status
 * @property {"PERFECT"|"GOOD"|null} judgement
 * @property {number} holdProgress Progres tahan 0..1 untuk tuts panjang.
 */

/**
 * @typedef {Object} GameEvent
 * @property {"hit"|"miss"|"empty"|"holdComplete"|"holdRelease"|"shockwave"} type
 * @property {number} lane
 * @property {"PERFECT"|"GOOD"} [judgement]
 * @property {number} [dt] Selisih waktu pinch terhadap not (detik, + = terlambat).
 * @property {boolean} [isHold] true jika not memiliki durasi tahan.
 * @property {number} [bonus] Tambahan skor saat tahan selesai penuh.
 * @property {number} [progress] Progres tahan 0..1 saat hold dilepas lebih awal.
 */

/**
 * Ubah JSON beatmap menjadi daftar Note terurut.
 * Menerima format array `[{time, lane, duration?}]` atau objek `{notes:[...]}`, lane 1..4.
 * @param {any} json
 * @returns {Note[]}
 */
export function parseBeatmap(json) {
  const raw = Array.isArray(json) ? json : json?.notes;
  if (!Array.isArray(raw)) throw new Error("Format beatmap tidak dikenali.");
  return raw
    .filter((n) => Number.isFinite(n.time) && n.lane >= 1 && n.lane <= 4)
    .map((n) => {
      const duration = Number.isFinite(n.duration) && n.duration > 0.05 ? n.duration : 0;
      return {
        time: n.time,
        duration,
        holdEnd: n.time + duration,
        lane: n.lane - 1,
        status: "PENDING",
        judgement: null,
        holdProgress: 0,
        _releaseAt: null,
      };
    })
    .sort((a, b) => a.time - b.time);
}

export class TileEngine {
  /**
   * @param {Note[]} notes
   * @param {typeof import("../config.js").CONFIG} cfg
   */
  constructor(notes, cfg) {
    this.cfg = cfg;
    this.notes = notes;
    /** Detik terakhir yang masih punya not (termasuk ekor hold), dihitung sekali. */
    this.lastNoteEnd = notes.reduce((m, n) => Math.max(m, n.holdEnd), 0);
    this.state = STATE.START;
    this._prePauseState = STATE.PLAYING;
    this.reset();
  }

  /** Kembalikan semua not dan skor ke kondisi awal. */
  reset() {
    for (const n of this.notes) {
      n.status = "PENDING";
      n.judgement = null;
      n.holdProgress = 0;
      n._releaseAt = null;
    }
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.counts = { PERFECT: 0, GOOD: 0, MISS: 0 };
    this.feverGauge = 0;
    this.feverUntil = -Infinity;
    this.feverShieldUntil = -Infinity;
    this._prePauseState = STATE.PLAYING;
    this._nextIdx = 0; // indeks not tertua yang mungkin masih PENDING (optimasi)
  }

  /** Mulai permainan baru (hitung mundur dikendalikan jam lagu yang negatif). */
  start() {
    this.reset();
    this.state = STATE.COUNTDOWN;
  }

  /** Kembali ke layar awal. */
  toStartScreen() {
    this.state = STATE.START;
  }

  /**
   * Jeda permainan yang sedang berlangsung (COUNTDOWN atau PLAYING).
   * @returns {boolean}
   */
  pause() {
    if (this.state !== STATE.PLAYING && this.state !== STATE.COUNTDOWN) return false;
    this._prePauseState = this.state;
    this.state = STATE.PAUSED;
    return true;
  }

  /**
   * Lanjutkan permainan dari kondisi PAUSED.
   * @returns {boolean}
   */
  resume() {
    if (this.state !== STATE.PAUSED) return false;
    this.state = this._prePauseState || STATE.PLAYING;
    for (const n of this.notes) n._releaseAt = null;
    return true;
  }

  /**
   * Ganti daftar not ketika pemain berpindah lagu.
   * @param {Note[]} notes
   */
  setNotes(notes) {
    this.notes = notes;
    this.lastNoteEnd = notes.reduce((m, n) => Math.max(m, n.holdEnd), 0);
    this.reset();
    this.state = STATE.START;
  }

  /**
   * Perbarui state, progres hold note, perisai Fever Shockwave, dan tandai not lewat batas sebagai MISS.
   * @param {number} songTime Detik lagu (negatif saat hitung mundur).
   * @param {number} songDuration
   * @param {boolean[]} [pressedLanes] Status jari sedang menjepit tiap jalur (0..3).
   * @param {boolean} [palmOpen] true jika telapak tangan sedang terbuka (untuk masa tenggang aktivasi Fever).
   * @returns {GameEvent[]} Event miss / holdComplete / shockwave pada frame ini.
   */
  update(songTime, songDuration, pressedLanes = [false, false, false, false], palmOpen = false) {
    const events = [];
    if (this.state === STATE.COUNTDOWN && songTime >= 0) this.state = STATE.PLAYING;
    if (this.state !== STATE.PLAYING && this.state !== STATE.COUNTDOWN) return events;

    const inputTime = songTime - this.cfg.INPUT_OFFSET;
    const shield = this.isFeverShield(songTime);
    // Masa tenggang singkat saat pemain sedang membuka telapak tangan (0.2s) untuk mengaktifkan Fever,
    // agar not yang kebetulan melintas di jeda buka tangan tidak terlanjur auto-miss.
    const palmGrace = this.feverReady && palmOpen ? (this.cfg.PALM_HOLD_SEC ?? 0.2) + 0.14 : 0;

    for (let i = this._nextIdx; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (n.time - songTime > 0 && n.status === "PENDING") break; // not berikutnya belum sampai
      if (n.status === "PENDING") {
        if (shield && songTime >= n.time) {
          // Fever Shockwave Shield: sapu bersih not yang lewat sebagai PERFECT agar streak tidak putus!
          n.status = "HIT";
          n.judgement = "PERFECT";
          n.holdProgress = 1;
          this.counts.PERFECT++;
          this.combo++;
          this.maxCombo = Math.max(this.maxCombo, this.combo);
          const comboBonus = 1 + Math.min(this.combo, 50) * 0.01;
          const feverMult = this.isFever(songTime) ? this.cfg.FEVER_MULTIPLIER : 1;
          const holdExtra = n.duration > 0 ? Math.round(this.cfg.SCORE_PERFECT * 0.5 * feverMult) : 0;
          this.score += Math.round(this.cfg.SCORE_PERFECT * comboBonus * feverMult) + holdExtra;
          events.push({ type: "shockwave", lane: n.lane, judgement: "PERFECT", isHold: n.duration > 0 });
        } else if (songTime - n.time > this.cfg.HIT_WINDOW_GOOD + palmGrace) {
          n.status = "MISS";
          this.counts.MISS++;
          this.combo = 0;
          events.push({ type: "miss", lane: n.lane });
        }
      } else if (n.status === "HOLDING") {
        n.holdProgress = Math.max(0, Math.min(1, (inputTime - n.time) / n.duration));
        const reachedEnd = inputTime >= n.holdEnd - 0.08;
        const stillPressed = !!pressedLanes[n.lane] || shield || (this.feverReady && palmOpen);
        const releaseGrace = this.cfg.HOLD_RELEASE_GRACE_SEC ?? 0.09;
        if (reachedEnd || (shield && songTime >= n.time)) {
          n.status = "HIT";
          n.holdProgress = 1;
          n._releaseAt = null;
          const fever = this.isFever(songTime) ? this.cfg.FEVER_MULTIPLIER : 1;
          const bonus = Math.round(this.cfg.SCORE_PERFECT * 0.5 * fever);
          this.score += bonus;
          events.push({ type: "holdComplete", lane: n.lane, bonus });
        } else if (stillPressed) {
          n._releaseAt = null;
        } else if (inputTime > n.time + 0.08) {
          n._releaseAt ??= songTime;
          if (songTime - n._releaseAt >= releaseGrace) {
            // Dilepas lebih awal melewati grace jitter: tetap tercatat HIT dari awal tekan, tanpa bonus tahan penuh.
            n.status = "HIT";
            n._releaseAt = null;
            events.push({ type: "holdRelease", lane: n.lane, progress: n.holdProgress });
          }
        }
      }
    }
    while (
      this._nextIdx < this.notes.length &&
      (this.notes[this._nextIdx].status === "HIT" || this.notes[this._nextIdx].status === "MISS")
    ) {
      this._nextIdx++;
    }

    const endTime = Math.max(songDuration, this.lastNoteEnd + this.cfg.HIT_WINDOW_GOOD) + 0.5;
    if (this.state === STATE.PLAYING && songTime > endTime) this.state = STATE.RESULT;
    return events;
  }

  /**
   * Evaluasi pinch pada sebuah jalur.
   * @param {number} lane 0..3
   * @param {number} songTime Jam lagu saat pinch terdeteksi.
   * @returns {GameEvent | null} null jika permainan tidak sedang berjalan.
   */
  handlePress(lane, songTime) {
    if (this.state !== STATE.PLAYING && this.state !== STATE.COUNTDOWN) return null;
    // Kompensasi latensi kamera: gerakan sebenarnya terjadi INPUT_OFFSET detik lebih awal.
    const t = songTime - this.cfg.INPUT_OFFSET;

    let best = null;
    for (let i = this._nextIdx; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (n.time - t > this.cfg.HIT_WINDOW_GOOD) break;
      if (n.lane !== lane || n.status !== "PENDING") continue;
      if (Math.abs(n.time - t) <= this.cfg.HIT_WINDOW_GOOD && (!best || Math.abs(n.time - t) < Math.abs(best.time - t))) {
        best = n;
      }
    }
    if (!best) return { type: "empty", lane };

    const dt = t - best.time;
    const judgement = Math.abs(dt) <= this.cfg.HIT_WINDOW_PERFECT ? "PERFECT" : "GOOD";
    const isHold = best.duration > 0;
    best.status = isHold ? "HOLDING" : "HIT";
    best.judgement = judgement;
    best.holdProgress = 0;
    best._releaseAt = null;
    this.counts[judgement]++;
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);

    const base = judgement === "PERFECT" ? this.cfg.SCORE_PERFECT : this.cfg.SCORE_GOOD;
    const comboBonus = 1 + Math.min(this.combo, 50) * 0.01; // maks +50%
    const fever = this.isFever(songTime) ? this.cfg.FEVER_MULTIPLIER : 1;
    this.score += Math.round(base * comboBonus * fever);
    if (!this.isFever(songTime)) this.feverGauge = Math.min(1, this.feverGauge + this.cfg.FEVER_GAIN_PER_HIT);

    return { type: "hit", lane, judgement, dt, isHold };
  }

  /** @returns {boolean} gauge Fever penuh dan siap diaktifkan. */
  get feverReady() {
    return this.feverGauge >= 1;
  }

  /**
   * Aktifkan Fever Mode jika gauge penuh (dipicu gestur telapak terbuka).
   * @param {number} songTime
   * @returns {boolean} true jika berhasil aktif.
   */
  activateFever(songTime) {
    if (this.state !== STATE.PLAYING || !this.feverReady || this.isFever(songTime)) return false;
    this.feverUntil = songTime + this.cfg.FEVER_DURATION_SEC;
    this.feverShieldUntil = songTime + (this.cfg.FEVER_SHIELD_SEC ?? 0.75);
    this.feverGauge = 0;
    return true;
  }

  /**
   * @param {number} songTime
   * @returns {boolean}
   */
  isFever(songTime) {
    return songTime < this.feverUntil;
  }

  /**
   * true selama perisai gelombang kejut Fever aktif (otomatis menyapu tuts jadi PERFECT).
   * @param {number} songTime
   * @returns {boolean}
   */
  isFeverShield(songTime) {
    return songTime < this.feverShieldUntil;
  }

  /** Persentase akurasi: PERFECT = 100%, GOOD = 50%, MISS = 0%. */
  get accuracy() {
    const total = this.counts.PERFECT + this.counts.GOOD + this.counts.MISS;
    return total ? ((this.counts.PERFECT + 0.5 * this.counts.GOOD) / total) * 100 : 0;
  }

  /** Peringkat akhir (S / A / B / C) berdasarkan akurasi. */
  get grade() {
    const acc = this.accuracy;
    if (acc >= 93) return "S";
    if (acc >= 80) return "A";
    if (acc >= 65) return "B";
    return "C";
  }

  /**
   * Not yang perlu digambar (belum dinilai dan masih dalam jangkauan layar).
   * @param {number} songTime
   * @returns {Note[]}
   */
  visibleNotes(songTime) {
    const out = [];
    for (let i = this._nextIdx; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (n.time - songTime > this.cfg.LOOKAHEAD_SEC) break;
      if (n.status === "PENDING" || n.status === "HOLDING") out.push(n);
    }
    return out;
  }
}
