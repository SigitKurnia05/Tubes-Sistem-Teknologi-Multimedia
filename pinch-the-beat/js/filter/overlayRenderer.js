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
 * @property {number} [zoom]
 * @property {number} [songDuration]
 * @property {{score:number, accuracy:number, grade:string} | null} [bestScore]
 * @property {boolean} [isNewBest]
 * @property {{dtMs:number, atMs:number} | null} [lastTiming]
 */

export class OverlayRenderer {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {typeof import("../config.js").CONFIG} cfg
   * @param {import("./effects.js").EffectSystem} effects
   */
  constructor(canvas, cfg, effects) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.cfg = cfg;
    this.effects = effects;
    this.mascot = cfg.MASCOT_URL ? new MascotAnimator(cfg.MASCOT_URL, cfg.MASCOT_BACK_URL) : null;
    /** Transisi halus 0..1 untuk efek spesial Hype (terbuka saat combo >= MASCOT_COMBO_THRESHOLD). */
    this.hypeBlend = 0;
    this._lastT = 0;

    // Cache geometri jalur agar tidak mengalokasi objek baru di tiap panggilan laneRect().
    this._cachedW = 0;
    this._lanes = [
      { x: 0, w: 0 },
      { x: 0, w: 0 },
      { x: 0, w: 0 },
      { x: 0, w: 0 },
    ];

    // Kanvas offscreen kecil untuk vignette Beat Pulse agar tidak memanggil createRadialGradient 1280×720 tiap frame.
    this._vigCanvas = document.createElement("canvas");
    this._vigCanvas.width = 256;
    this._vigCanvas.height = 144;
    this._vigCtx = this._vigCanvas.getContext("2d");
    this._vigHue = -1;
    this._vigInner = false;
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
    const W = this.W;
    if (W !== this._cachedW) {
      this._cachedW = W;
      const areaW = W * 0.56;
      const w = areaW / 4;
      const left = (W - areaW) / 2;
      for (let i = 0; i < 4; i++) {
        this._lanes[i].x = left + i * w;
        this._lanes[i].w = w;
      }
    }
    return this._lanes[lane];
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
    // Denyut kamera mengikuti energi musik (Stage.cameraZoom).
    if (f.zoom && f.zoom > 1.0005) {
      ctx.translate(this.W / 2, this.H / 2);
      ctx.scale(f.zoom, f.zoom);
      ctx.translate(-this.W / 2, -this.H / 2);
    }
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

  /** Layer 2: EFEK AUDIO "Beat Pulse" — vignette offscreen ter-cache yang menyala penuh saat Hype & Fever. */
  drawBeatPulse(beat, fever, hypeBlend, t) {
    const { ctx, W, H } = this;
    const e = beat.energy;
    const colorBoost = fever ? 1 : hypeBlend;
    const hue = fever ? (t * 140) % 360 : hypeBlend > 0.01 ? (t * 55 + 290) % 360 : 260;
    const qHue = Math.round(hue / 6) * 6;
    const hasInner = colorBoost > 0.01;

    if (qHue !== this._vigHue || hasInner !== this._vigInner) {
      this._vigHue = qHue;
      this._vigInner = hasInner;
      const vw = this._vigCanvas.width;
      const vh = this._vigCanvas.height;
      const vc = this._vigCtx;
      const g = vc.createRadialGradient(vw / 2, vh / 2, vh * 0.18, vw / 2, vh / 2, vh * 0.85);
      g.addColorStop(0, hasInner ? `hsla(${(qHue + 40) % 360} 90% 55% / 0.14)` : "rgba(0,0,0,0)");
      g.addColorStop(1, `hsla(${qHue} 92% 56% / 1)`);
      vc.clearRect(0, 0, vw, vh);
      vc.fillStyle = g;
      vc.fillRect(0, 0, vw, vh);
    }

    ctx.save();
    ctx.globalAlpha = Math.min(0.95, 0.18 + colorBoost * 0.34 + e * 0.55);
    ctx.drawImage(this._vigCanvas, 0, 0, W, H);
    ctx.restore();

    for (const r of this.effects.rings) {
      const k = 1 - r.life / 0.6;
      ctx.strokeStyle = `hsla(${qHue} 90% 70% / ${r.life / 0.6 * (0.6 + colorBoost * 0.25)})`;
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

    // Garis pemisah vertikal antar jalur (5 garis dalam 1 path, 2 pass tanpa shadowBlur).
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i <= 4; i++) {
      const lx = i < 4 ? this.laneRect(i).x : this.laneRect(3).x + this.laneRect(3).w;
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx, H);
    }
    ctx.strokeStyle = colorful ? `hsla(${(t * (f.fever ? 140 : 55)) % 360} 95% 70% / 0.24)` : "rgba(165, 216, 255, 0.2)";
    ctx.lineWidth = 5 + boost * 3 + f.beat.energy * 4;
    ctx.stroke();

    ctx.strokeStyle = colorful ? "rgba(255, 255, 255, 0.65)" : "rgba(255, 255, 255, 0.48)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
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

  /** Layer 4: tuts jatuh bergaya Piano Tiles (mendukung tuts pendek, progres hold, & identitas warna jari). */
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
      const baseColor = this.cfg.LANE_COLORS[n.lane];
      const accentColor = this.laneColor(n.lane, f.fever, t, hype);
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
      // Pertahankan kontras gelap pada tuts agar warna jari tetap mudah dibaca saat Fever/Hype (60 FPS, tanpa gradient/shadowBlur).
      ctx.fillStyle = holding ? "#0c192c" : "#070b14";
      roundRect(ctx, tx, ty, tw, h, 4);
      ctx.fill();

      // Progres tahan (n.holdProgress): isi energi menyala naik dari kepala tuts ke ekor saat ditahan.
      let prog = 0;
      let fillH = 0;
      if (holding && isHold) {
        prog = Math.max(0.06, Math.min(1, n.holdProgress));
        fillH = Math.max(8, h * prog);
        ctx.save();
        ctx.globalAlpha = 0.58;
        ctx.fillStyle = baseColor;
        ctx.fillRect(tx + 2, ty + h - fillH, tw - 4, fillH);
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(tx + 2, ty + h - fillH, tw - 4, 4);
        ctx.restore();
      }

      // Kilau atas bergaya Piano Tiles.
      const glossH = Math.min(tileH, h) * 0.22;
      ctx.fillStyle = holding ? "rgba(255, 255, 255, 0.24)" : "rgba(22, 78, 148, 0.45)";
      roundRect(ctx, tx + 2, ty + 2, tw - 4, glossH, 3);
      ctx.fill();

      // Identitas warna jari permanen pada tepi atas & bawah (+ garis samping saat Fever/Hype).
      ctx.fillStyle = baseColor;
      ctx.fillRect(tx + 1, ty + 1, tw - 2, 5);
      ctx.fillRect(tx + 1, ty + h - 5, tw - 2, 5);
      if (colorful) {
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.fillRect(tx + 1, ty + 6, 3, Math.max(0, h - 11));
        ctx.fillRect(tx + tw - 4, ty + 6, 3, Math.max(0, h - 11));
        ctx.restore();
      }

      // Garis tepi tuts: putih saat ditahan, pelangi saat Fever/Hype.
      ctx.strokeStyle = holding ? "#ffffff" : colorful ? accentColor : "rgba(255, 255, 255, 0.28)";
      ctx.lineWidth = holding ? 2.5 : colorful ? 2 : 1.5;
      roundRect(ctx, tx, ty, tw, h, 4);
      ctx.stroke();

      // Motif lingkaran kepala, panah tahan, & titik akhir ekor hold (2-pass halo tanpa shadowBlur).
      const cx = tx + tw / 2;
      const headCy = ty + h - Math.min(tileH * 0.32, h * 0.32);
      const baseR = Math.max(7, Math.min(tw, tileH) * 0.09);
      const r = holding ? baseR * (1 + 0.22 * Math.sin(t * 22)) : baseR;
      const ringColor = holding ? "#ffffff" : baseColor;
      const tailCapY = ty + 12;
      const spineTop = isHold ? tailCapY + 5 : ty + 8;
      const spineBottom = headCy - r;

      if (spineBottom > spineTop) {
        ctx.strokeStyle = holding ? baseColor : colorful ? accentColor : baseColor;
        ctx.globalAlpha = holding ? 0.85 : 0.58;
        ctx.lineWidth = isHold ? 4 : 1.5;
        ctx.beginPath();
        ctx.moveTo(cx, spineTop);
        ctx.lineTo(cx, spineBottom);
        ctx.stroke();

        if (holding && isHold) {
          const litTop = Math.max(spineTop, ty + h - fillH);
          if (spineBottom > litTop) {
            ctx.strokeStyle = "#ffffff";
            ctx.globalAlpha = 0.95;
            ctx.lineWidth = 4.5;
            ctx.beginPath();
            ctx.moveTo(cx, litTop);
            ctx.lineTo(cx, spineBottom);
            ctx.stroke();
          }
        }
      }

      // Titik penutup ekor di ujung atas hold note agar langsung terbaca bedanya dengan tuts tap biasa.
      if (isHold && tailCapY < headCy - r - 6) {
        ctx.globalAlpha = holding ? 0.98 : 0.9;
        ctx.fillStyle = holding ? "#ffffff" : baseColor;
        ctx.beginPath();
        ctx.arc(cx, tailCapY, holding ? 6 : 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      ctx.strokeStyle = ringColor;
      ctx.globalAlpha = 0.24;
      ctx.lineWidth = holding ? 8 : 6;
      ctx.beginPath();
      ctx.arc(cx, headCy, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = 0.96;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(cx, headCy, r, 0, Math.PI * 2);
      ctx.stroke();

      // Ikon panah ke atas (▲) di dalam lingkaran kepala hold note sebagai petunjuk visual "tahan".
      if (isHold) {
        const chev = r * 0.48;
        ctx.globalAlpha = holding ? 1 : 0.9;
        ctx.fillStyle = holding ? "#ffffff" : baseColor;
        ctx.beginPath();
        ctx.moveTo(cx, headCy - chev);
        ctx.lineTo(cx + chev, headCy + chev * 0.75);
        ctx.lineTo(cx - chev, headCy + chev * 0.75);
        ctx.closePath();
        ctx.fill();
      }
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
      roundRect(ctx, leftEdge - 2, topY - 4, totalW + 4, boxH + 8, 8);
      ctx.strokeStyle = "rgba(255, 212, 59, 0.28)";
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.strokeStyle = "#ffd43b";
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.restore();
    }
    const holdingLanes = [false, false, false, false];
    if (f.engine.state === STATE.PLAYING || f.engine.state === STATE.PAUSED) {
      for (const n of f.engine.visibleNotes(f.songTime)) {
        if (n.status === "HOLDING") holdingLanes[n.lane] = true;
      }
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "600 18px system-ui, sans-serif";
    for (let i = 0; i < 4; i++) {
      const { x, w } = this.laneRect(i);
      const tx = x + 2;
      const tw = w - 4;
      const baseColor = this.cfg.LANE_COLORS[i];
      const color = this.laneColor(i, f.fever, t, hype);
      const pressed = f.pinch.pressed[i];
      const isHoldingLane = holdingLanes[i];

      if (pressed || isHoldingLane) {
        ctx.fillStyle = isHoldingLane ? baseColor : color;
        ctx.globalAlpha = isHoldingLane ? 0.94 : 0.88;
        roundRect(ctx, tx, topY, tw, boxH, 4);
        ctx.fill();
        ctx.fillStyle = isHoldingLane ? "rgba(255, 255, 255, 0.34)" : "rgba(116, 192, 252, 0.45)";
        ctx.fillRect(tx + 2, topY + 2, tw - 4, boxH * 0.42);
      } else {
        ctx.fillStyle = "rgba(8, 14, 28, 0.55)";
        ctx.globalAlpha = 1;
        roundRect(ctx, tx, topY, tw, boxH, 4);
        ctx.fill();
      }

      // Aksen warna jari permanen di bawah tombol agar tetap jelas pemetaan jarinya saat Fever/Hype.
      ctx.globalAlpha = pressed || isHoldingLane ? 1 : 0.85;
      ctx.fillStyle = baseColor;
      ctx.fillRect(tx, topY + boxH - 5, tw, 5);

      ctx.globalAlpha = 1;
      if (isHoldingLane) {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.42)";
        ctx.lineWidth = 7;
        roundRect(ctx, tx - 1, topY - 1, tw + 2, boxH + 2, 5);
        ctx.stroke();
      }
      ctx.strokeStyle = pressed || isHoldingLane ? "#ffffff" : "rgba(255, 255, 255, 0.45)";
      ctx.lineWidth = pressed || isHoldingLane ? 3 : 1.5;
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

  /** Layer 8: HUD progres lagu, skor, combo, timing, Fever gauge, warning tangan, FPS, latensi, REC. */
  drawHud(f, hype = false) {
    const { ctx, W } = this;
    const e = f.engine;
    const showProgress = (e.state === STATE.PLAYING || e.state === STATE.PAUSED) && f.songDuration > 0;
    ctx.save();

    if (showProgress) {
      const frac = Math.max(0, Math.min(1, f.songTime / f.songDuration));
      ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
      ctx.fillRect(0, 0, W, 5);
      ctx.fillStyle = f.fever ? "#ffd43b" : "#74c0fc";
      ctx.fillRect(0, 0, W * frac, 5);
    }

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

    // Indikator Early / Late singkat untuk membantu kalibrasi INPUT_OFFSET.
    if (f.lastTiming && e.state === STATE.PLAYING && performance.now() - f.lastTiming.atMs < 900) {
      const ms = f.lastTiming.dtMs;
      const absMs = Math.abs(ms);
      if (absMs > 25 || f.debug) {
        const text =
          absMs <= 25
            ? `ON BEAT (${ms >= 0 ? "+" : ""}${ms}ms)`
            : ms < 0
              ? `EARLY -${absMs}ms`
              : `LATE +${ms}ms`;
        const col = absMs <= 25 ? "#8ce99a" : ms < 0 ? "#74c0fc" : "#ffa94d";
        ctx.font = "700 13px ui-monospace, monospace";
        const tw = ctx.measureText(text).width + 18;
        ctx.fillStyle = "rgba(8, 12, 26, 0.76)";
        roundRect(ctx, 24, 142, tw, 24, 12);
        ctx.fill();
        ctx.fillStyle = col;
        ctx.fillText(text, 33, 147);
      }
    }

    // Peringatan bila tangan tidak terlihat di frame kamera.
    if (!f.landmarks && (e.state === STATE.START || e.state === STATE.COUNTDOWN || e.state === STATE.PLAYING)) {
      const warnText = "⚠ Tangan tidak terdeteksi — arahkan telapak ke kamera";
      ctx.font = "600 15px system-ui, sans-serif";
      const pw = Math.min(W - 40, ctx.measureText(warnText).width + 32);
      const px = (W - pw) / 2;
      ctx.fillStyle = "rgba(40, 26, 4, 0.82)";
      roundRect(ctx, px, 18, pw, 34, 17);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 212, 59, 0.68)";
      ctx.lineWidth = 1.5;
      roundRect(ctx, px, 18, pw, 34, 17);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffd43b";
      ctx.fillText(warnText, W / 2, 26);
    }

    // Performa (kanan atas) — wajib tampil sesuai ketentuan tugas.
    ctx.textAlign = "right";
    ctx.font = "600 18px ui-monospace, monospace";
    const fpsColor = f.perf.fps >= 50 ? "#8ce99a" : f.perf.fps >= 30 ? "#ffd43b" : "#ff8787";
    ctx.fillStyle = fpsColor;
    ctx.fillText(`FPS ${f.perf.fps.toFixed(0)}`, W - 24, 20);
    ctx.fillStyle = "#fff";
    ctx.fillText(`Latensi ${f.perf.latencyMs.toFixed(0)} ms`, W - 24, 44);

    let nextRightY = 68;
    if (showProgress) {
      ctx.font = "600 15px ui-monospace, monospace";
      ctx.fillStyle = "#a5d8ff";
      ctx.fillText(`${formatSec(Math.max(0, f.songTime))} / ${formatSec(f.songDuration)}`, W - 24, nextRightY);
      nextRightY += 22;
    }
    if (f.recording) {
      ctx.font = "600 18px ui-monospace, monospace";
      ctx.fillStyle = Math.floor(performance.now() / 500) % 2 ? "#ff6b6b" : "#c92a2a";
      ctx.fillText("● REC", W - 24, nextRightY);
    }
    ctx.restore();
  }

  /** Layar START / COUNTDOWN / PAUSED / RESULT. */
  drawStateScreen(f) {
    const { ctx, W, H } = this;
    const e = f.engine;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff";
    if (e.state === STATE.START) {
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.fillRect(0, H * 0.18, W, H * 0.5);
      ctx.fillStyle = "#fff";
      ctx.font = "800 62px system-ui, sans-serif";
      ctx.fillText("Pinch the Beat", W / 2, H * 0.27);
      if (f.song) {
        ctx.font = "700 24px system-ui, sans-serif";
        ctx.fillStyle = "#ffd43b";
        const sub = f.song.subtitle ? `  ·  ${f.song.subtitle}` : "";
        ctx.fillText(`♪ ${f.song.title}${sub}`, W / 2, H * 0.35);
      }
      if (f.bestScore?.score > 0) {
        ctx.font = "600 18px system-ui, sans-serif";
        ctx.fillStyle = "#8ce99a";
        ctx.fillText(`Rekor Terbaik: ${f.bestScore.score} (Grade ${f.bestScore.grade})`, W / 2, H * 0.405);
      }
      ctx.fillStyle = "#fff";
      ctx.font = "500 22px system-ui, sans-serif";
      ctx.fillText("Jepit ibu jari dengan telunjuk / tengah / manis / kelingking untuk menekan jalur 1–4", W / 2, H * 0.48);
      ctx.fillText(
        f.loadingSong
          ? "Memuat audio & beatmap lagu…"
          : "Tahan telapak terbuka ✋, tekan Spasi, atau klik Mulai",
        W / 2,
        H * 0.555,
      );
      if (f.usingFallbackBgm && !f.loadingSong) {
        const bgmUrl = f.song?.bgmUrl || this.cfg.BGM_URL;
        const bgmName = bgmUrl.split("/").pop() || "BGM";
        ctx.font = "400 16px system-ui, sans-serif";
        ctx.fillStyle = "#ffd43b";
        ctx.fillText(`${bgmName} belum ada — memakai musik sintetis untuk uji coba`, W / 2, H * 0.625);
      }
    } else if (e.state === STATE.COUNTDOWN) {
      ctx.font = "800 140px system-ui, sans-serif";
      ctx.fillText(String(Math.max(1, Math.ceil(-f.songTime))), W / 2, H * 0.4);
    } else if (e.state === STATE.PAUSED) {
      ctx.fillStyle = "rgba(5, 6, 16, 0.72)";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#fff";
      ctx.font = "800 72px system-ui, sans-serif";
      ctx.fillText("JEDA", W / 2, H * 0.37);
      if (f.song) {
        ctx.font = "700 24px system-ui, sans-serif";
        ctx.fillStyle = "#ffd43b";
        ctx.fillText(`♪ ${f.song.title}`, W / 2, H * 0.47);
      }
      ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
      ctx.font = "500 22px system-ui, sans-serif";
      ctx.fillText("Tekan P atau klik Lanjut untuk melanjutkan · Esc untuk Menu", W / 2, H * 0.56);
    } else if (e.state === STATE.RESULT) {
      const s = f.perf.summary();
      const grade = e.grade;
      const gradeColors = { S: "#ffd43b", A: "#69db7c", B: "#74c0fc", C: "#ff8787" };
      const gradeColor = gradeColors[grade] ?? "#fff";
      ctx.fillStyle = "rgba(0,0,0,0.68)";
      ctx.fillRect(W * 0.18, H * 0.1, W * 0.64, H * 0.72);

      // Lencana Grade S / A / B / C di samping skor
      ctx.fillStyle = gradeColor;
      ctx.font = "900 72px system-ui, sans-serif";
      ctx.fillText(grade, W * 0.3, H * 0.2);

      ctx.fillStyle = "#fff";
      ctx.font = "800 48px system-ui, sans-serif";
      ctx.fillText(`Skor ${e.score}`, W * 0.54, H * 0.19);
      if (f.song) {
        ctx.font = "600 20px system-ui, sans-serif";
        ctx.fillStyle = "#ffd43b";
        ctx.fillText(`♪ ${f.song.title}`, W * 0.54, H * 0.255);
      }

      if (f.isNewBest) {
        ctx.font = "700 18px system-ui, sans-serif";
        ctx.fillStyle = "#ffd43b";
        ctx.fillText("★ REKOR BARU! ★", W / 2, H * 0.315);
      } else if (f.bestScore?.score > 0) {
        ctx.font = "600 18px system-ui, sans-serif";
        ctx.fillStyle = "#8ce99a";
        ctx.fillText(`Rekor Terbaik: ${f.bestScore.score} (Grade ${f.bestScore.grade})`, W / 2, H * 0.315);
      }

      ctx.fillStyle = "#fff";
      ctx.font = "500 22px system-ui, sans-serif";
      const lines = [
        `Akurasi ${e.accuracy.toFixed(1)}%   ·   Max combo ${e.maxCombo}`,
        `Perfect ${e.counts.PERFECT}   ·   Good ${e.counts.GOOD}   ·   Miss ${e.counts.MISS}`,
        `FPS rata-rata ${s.fpsAvg.toFixed(1)}   ·   FPS min (p5) ${s.fpsMin.toFixed(1)}`,
        `Latensi rata-rata ${s.latAvg.toFixed(0)} ms   ·   p95 ${s.latP95.toFixed(0)} ms   ·   pinch ${s.pinchLatAvg.toFixed(0)} ms`,
        "Tahan telapak terbuka ✋, tekan Spasi, atau klik Main Lagi",
      ];
      lines.forEach((l, i) => ctx.fillText(l, W / 2, H * (0.39 + i * 0.078)));
    }
    ctx.restore();
  }

  /** Overlay debug (tombol D): nilai d_norm 3D, curl, status lock tiap jari dan offset input. */
  drawDebug(f) {
    const { ctx, H } = this;
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.68)";
    ctx.fillRect(16, H - 154, 490, 138);
    ctx.font = "14px ui-monospace, monospace";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#fff";
    const mode = f.pinch.mode ?? "2D";
    const lastHitStr =
      f.lastTiming && performance.now() - f.lastTiming.atMs < 2500
        ? `  HIT ${f.lastTiming.dtMs >= 0 ? "+" : ""}${f.lastTiming.dtMs}ms`
        : "";
    ctx.fillText(
      `songTime ${f.songTime.toFixed(3)}s  OFFSET ${(f.inputOffset * 1000).toFixed(0)}ms  TRACK ${mode}${lastHitStr}`,
      26,
      H - 144,
    );
    for (let i = 0; i < 4; i++) {
      const d = f.pinch.distances?.[i];
      const c = f.pinch.curls?.[i];
      const tag = f.pinch.pressed[i]
        ? "PRESS"
        : f.pinch.pending === i
          ? "WAIT "
          : f.pinch.suppressed?.[i]
            ? "SUPP "
            : "  -  ";
      ctx.fillStyle = this.cfg.LANE_COLORS[i];
      ctx.fillText(
        `${this.cfg.LANE_NAMES[i].padEnd(10)} d=${d === undefined ? "  -  " : d.toFixed(3)} (<${this.cfg.PINCH_PRESS[i].toFixed(2)})  curl=${c === undefined ? " - " : c.toFixed(2)}  [${tag}]`,
        26,
        H - 118 + i * 24,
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

/** Format detik ke `M:SS`. */
function formatSec(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}
