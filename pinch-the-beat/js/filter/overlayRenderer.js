/**
 * @file Renderer canvas berlapis. Urutan layer (bawah ke atas):
 *   1. kamera (mirror) + peredup
 *   2. Beat Pulse: vignette & cincin yang bereaksi terhadap energi musik
 *   3. jalur 4 lane (pelangi saat Fever)
 *   4. tuts yang jatuh
 *   5. garis hit + kotak tombol per jari
 *   6. kerangka tangan + indikator jarak pinch
 *   7. partikel & teks judgement
 *   8. HUD (skor, combo, gauge Fever, FPS, latensi, REC) + layar state
 * PIC: Anggota 2.
 */
import { HAND_CONNECTIONS, LANE_FINGER_TIPS, LM } from "../tracking/geometry.js";
import { STATE } from "./tileEngine.js";
import { MascotAnimator } from "./mascot.js";

/**
 * @typedef {Object} RenderFrame
 * @property {HTMLVideoElement} video
 * @property {Array<{x:number,y:number}> | null} landmarks
 * @property {import("../tracking/pinchDetector.js").PinchResult} pinch
 * @property {import("../tracking/gestureDetector.js").PalmState} palm
 * @property {import("./tileEngine.js").TileEngine} engine
 * @property {number} songTime
 * @property {import("../audio/beatAnalyzer.js").BeatInfo} beat
 * @property {boolean} fever
 * @property {import("../utils/perfMonitor.js").PerfMonitor} perf
 * @property {boolean} recording
 * @property {boolean} debug
 * @property {number} inputOffset
 * @property {boolean} usingFallbackBgm
 * @property {{title:string, subtitle?:string, bpm?:number, bgmUrl?:string}} [song]
 * @property {boolean} [loadingSong]
 */

export class OverlayRenderer {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {typeof import("../config.js").CONFIG} cfg
   * @param {import("./effects.js").EffectSystem} effects
   */
  constructor(canvas, cfg, effects) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.cfg = cfg;
    this.effects = effects;
    this.mascot = cfg.MASCOT_URL ? new MascotAnimator(cfg.MASCOT_URL, cfg.MASCOT_BACK_URL) : null;
    /** Transisi halus 0..1 untuk efek spesial Hype (terbuka saat combo >= MASCOT_COMBO_THRESHOLD). */
    this.hypeBlend = 0;
    this._lastT = 0;
  }

  /** Lebar canvas (px). */
  get W() {
    return this.canvas.width;
  }

  /** Tinggi canvas (px). */
  get H() {
    return this.canvas.height;
  }

  /** Posisi y garis hit (px). */
  get hitY() {
    return this.H * this.cfg.HIT_LINE_Y;
  }

  /**
   * Kotak horizontal sebuah jalur. Area jalur = 56% lebar layar di tengah.
   * @param {number} lane
   * @returns {{x:number, w:number}}
   */
  laneRect(lane) {
    const areaW = this.W * 0.56;
    const w = areaW / 4;
    return { x: (this.W - areaW) / 2 + lane * w, w };
  }

  /**
   * Titik tengah tombol jalur di garis hit (dipakai main.js untuk posisi efek).
   * @param {number} lane
   * @returns {{x:number, y:number}}
   */
  padPosition(lane) {
    const { x, w } = this.laneRect(lane);
    return { x: x + w / 2, y: this.hitY };
  }

  /**
   * Warna jalur; berubah warna pelangi mengalir saat Hype (10× combo) dan makin cepat saat Fever.
   * @param {number} lane
   * @param {boolean} fever
   * @param {number} t detik
   * @param {boolean} [hype=false]
   * @returns {string}
   */
  laneColor(lane, fever, t, hype = false) {
    if (fever) return `hsl(${(t * 140 + lane * 90) % 360} 95% 62%)`;
    if (hype) return `hsl(${(t * 55 + lane * 85) % 360} 92% 62%)`;
    return this.cfg.LANE_COLORS[lane];
  }

  /**
   * Gambar satu frame lengkap.
   * @param {RenderFrame} f
   */
  render(f) {
    const { ctx } = this;
    const t = performance.now() / 1000;
    const dt = this._lastT > 0 ? Math.min(0.1, Math.max(0, t - this._lastT)) : 0.016;
    this._lastT = t;

    const threshold = this.cfg.MASCOT_COMBO_THRESHOLD ?? 10;
    const hype =
      (f.engine.state === STATE.PLAYING && f.engine.combo >= threshold) ||
      (f.engine.state === STATE.RESULT && f.engine.maxCombo >= threshold);
    const shieldActive =
      f.engine.state === STATE.PLAYING &&
      typeof f.engine.isFeverShield === "function" &&
      f.engine.isFeverShield(f.songTime);

    if (f.engine.state === STATE.START || f.engine.state === STATE.COUNTDOWN) {
      this.hypeBlend = 0;
    } else if (hype) {
      this.hypeBlend = Math.min(1, this.hypeBlend + dt * 2.6);
    } else {
      this.hypeBlend = Math.max(0, this.hypeBlend - dt * 3.0);
    }

    ctx.save();
    // Guncangan layar saat miss.
    if (this.effects.shake > 0) {
      const s = this.effects.shake * 12;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }

    this.drawCamera(f.video);
    this.drawBeatPulse(f.beat, f.fever, this.hypeBlend, t);
    this.drawLanes(f, t, hype);
    this.drawMascots(f, t, hype, shieldActive);
    this.drawTiles(f, t, hype);
    this.drawHitLine(f, t, hype, shieldActive);
    this.drawHand(f);
    this.effects.drawParticles(ctx);
    ctx.restore();

    this.drawHud(f, hype);
    this.drawStateScreen(f);
    if (f.debug) this.drawDebug(f);
  }

  /** Layer 1: kamera dicerminkan + diredupkan agar tuts kontras. */
  drawCamera(video) {
    const { ctx, W, H } = this;
    if (video.readyState >= 2) {
      ctx.save();
      ctx.translate(W, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, W, H);
      ctx.restore();
    } else {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, W, H);
    }
    ctx.fillStyle = "rgba(8, 8, 20, 0.45)";
    ctx.fillRect(0, 0, W, H);
  }

  /** Layer 2: EFEK AUDIO "Beat Pulse" — vignette berwarna yang menyala penuh saat Hype (10× combo) & Fever. */
  drawBeatPulse(beat, fever, hypeBlend, t) {
    const { ctx, W, H } = this;
    const e = beat.energy;
    const colorBoost = fever ? 1 : hypeBlend;
    const hue = fever ? (t * 140) % 360 : hypeBlend > 0.01 ? (t * 55 + 290) % 360 : 260;
    const g = ctx.createRadialGradient(W / 2, H / 2, H * (0.2 - colorBoost * 0.05), W / 2, H / 2, H * (0.75 + e * 0.25));
    g.addColorStop(0, colorBoost > 0 ? `hsla(${(hue + 40) % 360} 90% 55% / ${colorBoost * 0.1})` : "rgba(0,0,0,0)");
    g.addColorStop(1, `hsla(${hue} 92% 56% / ${0.15 + colorBoost * 0.34 + e * 0.55})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    for (const r of this.effects.rings) {
      const k = 1 - r.life / 0.6;
      ctx.strokeStyle = `hsla(${hue} 90% 70% / ${r.life / 0.6 * (0.6 + colorBoost * 0.25)})`;
      ctx.lineWidth = 6 * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(W / 2, this.hitY, 40 + k * W * 0.45, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  /** Layer 3: empat jalur bergaya Piano Tiles; menyala penuh warna saat Hype (10× combo) & Fever. */
  drawLanes(f, t, hype = false) {
    const { ctx, H } = this;
    const colorful = f.fever || this.hypeBlend > 0.01;
    const boost = f.fever ? 1 : this.hypeBlend;
    for (let i = 0; i < 4; i++) {
      const { x, w } = this.laneRect(i);
      const color = this.laneColor(i, f.fever, t, hype || this.hypeBlend > 0.01);
      const flashing = this.effects.laneFlash[i] > 0;
      ctx.save();
      ctx.globalAlpha = 0.08 + boost * 0.14 + f.beat.energy * 0.08 + this.effects.laneFlash[i] * 0.35;
      ctx.fillStyle = flashing ? this.effects.laneFlashColor[i] : colorful ? color : "#74c0fc";
      ctx.fillRect(x, 0, w, H);
      ctx.restore();
    }

    // Garis pemisah vertikal antar jalur (5 garis tepi untuk 4 kolom).
    ctx.save();
    ctx.strokeStyle = colorful ? "rgba(255, 255, 255, 0.62)" : "rgba(255, 255, 255, 0.45)";
    ctx.shadowColor = colorful ? `hsla(${(t * (f.fever ? 140 : 55)) % 360} 95% 70% / 0.85)` : "rgba(165, 216, 255, 0.8)";
    ctx.shadowBlur = 4 + boost * 8 + f.beat.energy * 14;
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= 4; i++) {
      const lx = i < 4 ? this.laneRect(i).x : this.laneRect(3).x + this.laneRect(3).w;
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx, H);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Layer 3.5: sepasang maskot reward 10× combo tanpa miss (muter 360° depan-belakang). */
  drawMascots(f, t, hype = false, shieldActive = false) {
    if (!this.mascot || this.hypeBlend <= 0.01) return;
    this.mascot.draw(this.ctx, {
      W: this.W,
      H: this.H,
      state: f.engine.state,
      songTime: f.songTime,
      bpm: f.song?.bpm ?? 120,
      energy: f.beat.energy,
      fever: f.fever,
      shieldActive,
      hype,
      visibility: this.hypeBlend,
      shake: this.effects.shake,
      nowSec: t,
    });
  }

  /** Layer 4: tuts jatuh bergaya Piano Tiles (mendukung tuts pendek maupun tahan panjang). */
  drawTiles(f, t, hype = false) {
    if (f.engine.state === STATE.START || f.engine.state === STATE.RESULT) return;
    const { ctx } = this;
    const tileH = this.H * 0.15;
    const pxPerSec = this.hitY / this.cfg.LOOKAHEAD_SEC;
    const colorful = f.fever || hype;
    for (const n of f.engine.visibleNotes(f.songTime)) {
      const dt = n.time - f.songTime;
      const y = this.hitY - dt * pxPerSec;
      const { x, w } = this.laneRect(n.lane);
      const tx = x + 2;
      const tw = w - 4;
      const color = this.laneColor(n.lane, f.fever, t, hype);
      const isHold = n.duration > 0;
      const holding = n.status === "HOLDING";

      let ty = y - tileH / 2;
      let h = tileH;
      if (isHold) {
        const tailY = this.hitY - (n.holdEnd - f.songTime) * pxPerSec;
        const headBottom = y + this.H * 0.04;
        const clampedBottom = holding ? Math.min(headBottom, this.hitY + this.H * 0.04) : headBottom;
        ty = tailY;
        h = Math.max(tileH * 0.7, clampedBottom - ty);
      }

      ctx.save();
      // Badan tuts: gelap kontras di mode normal, menyala berwarna penuh saat Hype (10× combo) / Fever / ditahan.
      const grad = ctx.createLinearGradient(0, ty, 0, ty + h);
      if (holding || colorful) {
        grad.addColorStop(0, "#ffffff");
        grad.addColorStop(0.14, holding ? "#4dabf7" : color);
        grad.addColorStop(1, holding ? color : f.fever ? "#1864ab" : "#1c2b59");
      } else {
        grad.addColorStop(0, "#0e3a6d");
        grad.addColorStop(0.38, "#070b14");
        grad.addColorStop(1, "#020307");
      }
      ctx.fillStyle = grad;
      roundRect(ctx, tx, ty, tw, h, 4);
      ctx.fill();

      // Kilau lengkung di bagian atas tuts + aksen warna jalur di tepi bawah.
      ctx.save();
      ctx.clip();
      ctx.fillStyle = holding || colorful ? "rgba(255, 255, 255, 0.28)" : "rgba(130, 200, 255, 0.14)";
      ctx.beginPath();
      ctx.ellipse(tx + tw / 2, ty + Math.min(tileH, h) * 0.24, tw * 0.65, Math.min(tileH, h) * 0.22, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = color;
      ctx.fillRect(tx, ty + h - 4, tw, 4);
      ctx.restore();

      // Garis tepi tuts yang tegas.
      ctx.strokeStyle = holding || colorful ? "rgba(255, 255, 255, 0.85)" : "rgba(255, 255, 255, 0.24)";
      ctx.lineWidth = holding ? 2.5 : 1.5;
      roundRect(ctx, tx, ty, tw, h, 4);
      ctx.stroke();

      // Motif lingkaran & garis vertikal di dalam tuts (memanjang otomatis pada hold note).
      const cx = tx + tw / 2;
      const headCy = ty + h - Math.min(tileH * 0.32, h * 0.32);
      const r = Math.max(7, Math.min(tw, tileH) * 0.09);
      const ringColor = holding || colorful ? "#ffffff" : "#4dabf7";
      ctx.strokeStyle = ringColor;
      ctx.globalAlpha = holding ? 0.9 : 0.45;
      ctx.lineWidth = isHold ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, ty + 8);
      ctx.lineTo(cx, headCy - r);
      ctx.stroke();

      ctx.globalAlpha = 0.95;
      ctx.shadowColor = ringColor;
      ctx.shadowBlur = holding ? 16 : 10;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, headCy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  /** Layer 5: garis hit dan tombol tuts piano di bagian bawah tiap jalur (+ perisai emas saat Fever Shockwave). */
  drawHitLine(f, t, hype = false, shieldActive = false) {
    const { ctx } = this;
    const y = this.hitY;
    const boxH = this.H * 0.085;
    const topY = y - boxH / 2;
    ctx.save();
    if (shieldActive) {
      const leftEdge = this.laneRect(0).x;
      const totalW = this.laneRect(3).x + this.laneRect(3).w - leftEdge;
      ctx.save();
      ctx.strokeStyle = "#ffd43b";
      ctx.shadowColor = "#ffd43b";
      ctx.shadowBlur = 22;
      ctx.lineWidth = 4;
      roundRect(ctx, leftEdge - 2, topY - 4, totalW + 4, boxH + 8, 8);
      ctx.stroke();
      ctx.restore();
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "600 18px system-ui, sans-serif";
    for (let i = 0; i < 4; i++) {
      const { x, w } = this.laneRect(i);
      const tx = x + 2;
      const tw = w - 4;
      const color = this.laneColor(i, f.fever, t, hype);
      const pressed = f.pinch.pressed[i];

      if (pressed) {
        const g = ctx.createLinearGradient(0, topY, 0, topY + boxH);
        g.addColorStop(0, "#74c0fc");
        g.addColorStop(1, color);
        ctx.fillStyle = g;
        ctx.globalAlpha = 0.88;
      } else {
        ctx.fillStyle = "rgba(8, 14, 28, 0.55)";
        ctx.globalAlpha = 1;
      }
      roundRect(ctx, tx, topY, tw, boxH, 4);
      ctx.fill();

      // Aksen warna jalur di bawah tombol agar tetap jelas pemetaan jarinya.
      ctx.globalAlpha = pressed ? 1 : 0.75;
      ctx.fillStyle = color;
      ctx.fillRect(tx, topY + boxH - 4, tw, 4);

      ctx.globalAlpha = 1;
      ctx.strokeStyle = pressed ? "#ffffff" : "rgba(255, 255, 255, 0.45)";
      ctx.lineWidth = pressed ? 3 : 1.5;
      roundRect(ctx, tx, topY, tw, boxH, 4);
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.fillText(this.cfg.LANE_NAMES[i], x + w / 2, y);
    }
    ctx.restore();
  }

  /** Layer 6: kerangka tangan, ibu jari kuning, ujung jari berwarna jalur, garis ke ibu jari. */
  drawHand(f) {
    const lm = f.landmarks;
    if (!lm) return;
    const { ctx, W, H } = this;
    const P = (i) => [lm[i].x * W, lm[i].y * H];

    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = 2;
    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.beginPath();
      ctx.moveTo(...P(a));
      ctx.lineTo(...P(b));
      ctx.stroke();
    }

    const [tx, ty] = P(LM.THUMB_TIP);
    LANE_FINGER_TIPS.forEach((tip, i) => {
      const [x, y] = P(tip);
      const d = f.pinch.distances?.[i] ?? 1;
      const near = Math.max(0, Math.min(1, 1 - (d - this.cfg.PINCH_PRESS[i]) / 0.5));
      // Garis ke ibu jari makin tebal saat jari mendekat: umpan balik visual sebelum "klik".
      ctx.globalAlpha = 0.15 + near * 0.6;
      ctx.strokeStyle = this.cfg.LANE_COLORS[i];
      ctx.lineWidth = 1 + near * 4;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = this.cfg.LANE_COLORS[i];
      ctx.beginPath();
      ctx.arc(x, y, f.pinch.pressed[i] ? 14 : 9, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = this.cfg.THUMB_COLOR;
    ctx.beginPath();
    ctx.arc(tx, ty, 11, 0, Math.PI * 2);
    ctx.fill();

    // Indikator progres gestur telapak terbuka (lingkaran di pergelangan).
    if (f.palm.open) {
      const [wx, wy] = P(LM.MIDDLE_MCP);
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(wx, wy, 34, -Math.PI / 2, -Math.PI / 2 + f.palm.progress * Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Layer 8: HUD skor, combo, Fever gauge, FPS, latensi, REC. */
  drawHud(f, hype = false) {
    const { ctx, W } = this;
    const e = f.engine;
    ctx.save();
    ctx.fillStyle = "#fff";
    ctx.font = "bold 34px system-ui, sans-serif";
    ctx.textBaseline = "top";
    ctx.fillText(`${e.score}`, 24, 20);
    ctx.font = hype ? "700 20px system-ui, sans-serif" : "600 20px system-ui, sans-serif";
    ctx.fillStyle = hype ? "#ffd43b" : "#fff";
    ctx.fillText(hype ? `Combo ${e.combo} 🔥` : `Combo ${e.combo}`, 24, 62);

    // Gauge Fever
    const gx = 24, gy = 96, gw = 200, gh = 14;
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    roundRect(ctx, gx, gy, gw, gh, 7);
    ctx.fill();
    const fill = f.fever ? Math.max(0, (e.feverUntil - f.songTime) / this.cfg.FEVER_DURATION_SEC) : e.feverGauge;
    ctx.fillStyle = f.fever ? `hsl(${(performance.now() / 6) % 360} 95% 60%)` : e.feverReady ? "#ffd43b" : "#f783ac";
    roundRect(ctx, gx, gy, gw * fill, gh, 7);
    ctx.fill();
    ctx.font = "600 15px system-ui, sans-serif";
    ctx.fillStyle = "#fff";
    const label = f.fever ? "FEVER ×2!" : e.feverReady ? "FEVER SIAP — buka telapak tangan ✋" : "Fever";
    ctx.fillText(label, gx, gy + 20);

    // Performa (kanan atas) — wajib tampil sesuai ketentuan tugas.
    ctx.textAlign = "right";
    ctx.font = "600 18px ui-monospace, monospace";
    const fpsColor = f.perf.fps >= 15 ? "#8ce99a" : "#ff8787";
    ctx.fillStyle = fpsColor;
    ctx.fillText(`FPS ${f.perf.fps.toFixed(0)}`, W - 24, 20);
    ctx.fillStyle = "#fff";
    ctx.fillText(`Latensi ${f.perf.latencyMs.toFixed(0)} ms`, W - 24, 44);
    if (f.recording) {
      ctx.fillStyle = Math.floor(performance.now() / 500) % 2 ? "#ff6b6b" : "#c92a2a";
      ctx.fillText("● REC", W - 24, 68);
    }
    ctx.restore();
  }

  /** Layar START / COUNTDOWN / RESULT. */
  drawStateScreen(f) {
    const { ctx, W, H } = this;
    const e = f.engine;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff";
    if (e.state === STATE.START) {
      ctx.fillStyle = "rgba(0,0,0,0.48)";
      ctx.fillRect(0, H * 0.2, W, H * 0.45);
      ctx.fillStyle = "#fff";
      ctx.font = "800 64px system-ui, sans-serif";
      ctx.fillText("Pinch the Beat", W / 2, H * 0.3);
      if (f.song) {
        ctx.font = "700 24px system-ui, sans-serif";
        ctx.fillStyle = "#ffd43b";
        const sub = f.song.subtitle ? `  ·  ${f.song.subtitle}` : "";
        ctx.fillText(`♪ ${f.song.title}${sub}`, W / 2, H * 0.38);
      }
      ctx.fillStyle = "#fff";
      ctx.font = "500 22px system-ui, sans-serif";
      ctx.fillText("Jepit ibu jari dengan telunjuk / tengah / manis / kelingking untuk menekan jalur 1–4", W / 2, H * 0.46);
      ctx.fillText(
        f.loadingSong
          ? "Memuat audio & beatmap lagu…"
          : "Tahan telapak terbuka ✋ untuk mulai  (atau tekan Spasi)",
        W / 2,
        H * 0.53,
      );
      if (f.usingFallbackBgm && !f.loadingSong) {
        const bgmUrl = f.song?.bgmUrl || this.cfg.BGM_URL;
        const bgmName = bgmUrl.split("/").pop() || "BGM";
        ctx.font = "400 16px system-ui, sans-serif";
        ctx.fillStyle = "#ffd43b";
        ctx.fillText(`${bgmName} belum ada — memakai musik sintetis untuk uji coba`, W / 2, H * 0.6);
      }
    } else if (e.state === STATE.COUNTDOWN) {
      ctx.font = "800 140px system-ui, sans-serif";
      ctx.fillText(String(Math.max(1, Math.ceil(-f.songTime))), W / 2, H * 0.4);
    } else if (e.state === STATE.RESULT) {
      const s = f.perf.summary();
      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.fillRect(W * 0.2, H * 0.11, W * 0.6, H * 0.68);
      ctx.fillStyle = "#fff";
      ctx.font = "800 50px system-ui, sans-serif";
      ctx.fillText(`Skor ${e.score}`, W / 2, H * 0.2);
      if (f.song) {
        ctx.font = "600 20px system-ui, sans-serif";
        ctx.fillStyle = "#ffd43b";
        ctx.fillText(`♪ ${f.song.title}`, W / 2, H * 0.265);
      }
      ctx.fillStyle = "#fff";
      ctx.font = "500 23px system-ui, sans-serif";
      const lines = [
        `Akurasi ${e.accuracy.toFixed(1)}%   ·   Max combo ${e.maxCombo}`,
        `Perfect ${e.counts.PERFECT}   ·   Good ${e.counts.GOOD}   ·   Miss ${e.counts.MISS}`,
        `FPS rata-rata ${s.fpsAvg.toFixed(1)}   ·   FPS min (p5) ${s.fpsMin.toFixed(1)}`,
        `Latensi rata-rata ${s.latAvg.toFixed(0)} ms   ·   p95 ${s.latP95.toFixed(0)} ms   ·   pinch ${s.pinchLatAvg.toFixed(0)} ms`,
        "Tahan telapak terbuka ✋ untuk main lagi",
      ];
      lines.forEach((l, i) => ctx.fillText(l, W / 2, H * (0.35 + i * 0.08)));
    }
    ctx.restore();
  }

  /** Overlay debug (tombol D): nilai d_norm tiap jari dan offset input, untuk kalibrasi. */
  drawDebug(f) {
    const { ctx, H } = this;
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(16, H - 150, 340, 134);
    ctx.font = "15px ui-monospace, monospace";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#fff";
    ctx.fillText(`songTime ${f.songTime.toFixed(3)} s   INPUT_OFFSET ${(f.inputOffset * 1000).toFixed(0)} ms`, 26, H - 142);
    for (let i = 0; i < 4; i++) {
      const d = f.pinch.distances?.[i];
      ctx.fillStyle = this.cfg.LANE_COLORS[i];
      ctx.fillText(
        `${this.cfg.LANE_NAMES[i].padEnd(10)} d=${d === undefined ? "  -  " : d.toFixed(3)}  on<${this.cfg.PINCH_PRESS[i]}`,
        26, H - 118 + i * 22,
      );
    }
    ctx.restore();
  }
}

/**
 * Path persegi panjang bersudut bulat (tidak semua browser lama punya ctx.roundRect).
 * @param {CanvasRenderingContext2D} ctx
 */
function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
