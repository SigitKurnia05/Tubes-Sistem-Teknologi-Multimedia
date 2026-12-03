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
  RESULT: "RESULT",
});

/**
 * @typedef {Object} Note
 * @property {number} time Detik dalam lagu.
 * @property {number} lane Jalur 0..3.
 * @property {"PENDING"|"HIT"|"MISS"} status
 * @property {"PERFECT"|"GOOD"|null} judgement
 */

/**
 * @typedef {Object} GameEvent
 * @property {"hit"|"miss"|"empty"} type
 * @property {number} lane
 * @property {"PERFECT"|"GOOD"} [judgement]
 * @property {number} [dt] Selisih waktu pinch terhadap not (detik, + = terlambat).
 */

/**
 * Ubah JSON beatmap menjadi daftar Note terurut.
 * Menerima format array `[{time, lane}]` atau objek `{notes:[{time, lane}]}`, lane 1..4.
 * @param {any} json
 * @returns {Note[]}
 */
export function parseBeatmap(json) {
  const raw = Array.isArray(json) ? json : json?.notes;
  if (!Array.isArray(raw)) throw new Error("Format beatmap tidak dikenali.");
  return raw
    .filter((n) => Number.isFinite(n.time) && n.lane >= 1 && n.lane <= 4)
    .map((n) => ({ time: n.time, lane: n.lane - 1, status: "PENDING", judgement: null }))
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
    this.state = STATE.START;
    this.reset();
  }

  /** Kembalikan semua not dan skor ke kondisi awal. */
  reset() {
    for (const n of this.notes) {
      n.status = "PENDING";
      n.judgement = null;
    }
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.counts = { PERFECT: 0, GOOD: 0, MISS: 0 };
    this.feverGauge = 0;
    this.feverUntil = -Infinity;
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
   * Perbarui state dan tandai not yang lewat batas sebagai MISS (auto-miss).
   * @param {number} songTime Detik lagu (negatif saat hitung mundur).
   * @param {number} songDuration
   * @returns {GameEvent[]} Event miss pada frame ini.
   */
  update(songTime, songDuration) {
    const events = [];
    if (this.state === STATE.COUNTDOWN && songTime >= 0) this.state = STATE.PLAYING;
    if (this.state !== STATE.PLAYING && this.state !== STATE.COUNTDOWN) return events;

    for (let i = this._nextIdx; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (n.time - songTime > 0) break; // not berikutnya belum sampai
      if (n.status === "PENDING" && songTime - n.time > this.cfg.HIT_WINDOW_GOOD) {
        n.status = "MISS";
        this.counts.MISS++;
        this.combo = 0;
        events.push({ type: "miss", lane: n.lane });
      }
    }
    while (this._nextIdx < this.notes.length && this.notes[this._nextIdx].status !== "PENDING") this._nextIdx++;

    const lastNote = this.notes.length ? this.notes[this.notes.length - 1].time : 0;
    const endTime = Math.max(songDuration, lastNote + this.cfg.HIT_WINDOW_GOOD) + 0.5;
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
    best.status = "HIT";
    best.judgement = judgement;
    this.counts[judgement]++;
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);

    const base = judgement === "PERFECT" ? this.cfg.SCORE_PERFECT : this.cfg.SCORE_GOOD;
    const comboBonus = 1 + Math.min(this.combo, 50) * 0.01; // maks +50%
    const fever = this.isFever(songTime) ? this.cfg.FEVER_MULTIPLIER : 1;
    this.score += Math.round(base * comboBonus * fever);
    if (!this.isFever(songTime)) this.feverGauge = Math.min(1, this.feverGauge + this.cfg.FEVER_GAIN_PER_HIT);

    return { type: "hit", lane, judgement, dt };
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

  /** Persentase akurasi: PERFECT = 100%, GOOD = 50%, MISS = 0%. */
  get accuracy() {
    const total = this.counts.PERFECT + this.counts.GOOD + this.counts.MISS;
    return total ? ((this.counts.PERFECT + 0.5 * this.counts.GOOD) / total) * 100 : 0;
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
      if (n.status === "PENDING") out.push(n);
    }
    return out;
  }
}
