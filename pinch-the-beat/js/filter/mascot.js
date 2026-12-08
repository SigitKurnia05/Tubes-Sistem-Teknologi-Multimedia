/**
 * @file Maskot joget kanan-kiri sinkron ketukan lagu (BPM + BeatAnalyzer) di sisi kiri & kanan jalur.
 * Maskot ini adalah efek reward spesial yang terbuka saat pemain mencapai streak combo tanpa miss
 * (MASCOT_COMBO_THRESHOLD, default 10×), hadir dengan pop-in memantul, aura penuh warna,
 * not musik melayang, serta pesta lebih heboh lagi saat Fever Mode aktif.
 */
import { STATE } from "./tileEngine.js";

const PARTY_SYMBOLS = ["♪", "♫", "✦"];

/** Kurva pantulan lembut saat maskot muncul (0..1 -> 0..~1.12..1). */
function easeOutBack(x) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

export class MascotAnimator {
  /**
   * @param {string} src URL aset gambar maskot transparan.
   */
  constructor(src) {
    this.img = new Image();
    this.ready = false;
    this.img.onload = () => {
      this.ready = this.img.naturalWidth > 0 && this.img.naturalHeight > 0;
    };
    this.img.onerror = () => {
      this.ready = false;
    };
    this.img.src = src;
  }

  /**
   * Gambar dua maskot (kiri & kanan luar area 4 jalur) yang joget sinkron irama.
   * Tidak menggambar apa pun ketika `visibility <= 0.01` (belum terbuka / belum 10× combo).
   * @param {CanvasRenderingContext2D} ctx
   * @param {{W:number, H:number, state:string, songTime:number, bpm:number, energy:number, fever:boolean, hype:boolean, visibility:number, shake:number, nowSec:number}} p
   */
  draw(ctx, p) {
    if (!this.ready) return;
    const visibility = Math.max(0, Math.min(1, p.visibility ?? 0));
    if (visibility <= 0.01) return;

    const { W, H, state, songTime, bpm, energy, fever, hype, shake, nowSec } = p;
    const isPlaying = state === STATE.PLAYING;
    const isResult = state === STATE.RESULT;

    // Hitung fase ketukan (beatPos) berdasarkan BPM lagu aktif saat bermain,
    // atau tempo perayaan saat layar hasil.
    const activeBpm = Number.isFinite(bpm) && bpm > 0 ? bpm : 120;
    let beatPos;
    if (isPlaying && songTime >= 0) {
      beatPos = songTime * (activeBpm / 60);
    } else if (isResult) {
      beatPos = nowSec * 1.9;
    } else {
      beatPos = nowSec * 1.4;
    }

    const beatIdx = Math.floor(beatPos);
    const frac = beatPos - beatIdx; // 0..1 dalam satu ketukan

    // Ukuran & posisi persis di sisi luar 4 jalur (area jalur = 0.22..0.78 W),
    // di bawah HUD skor/Fever (kiri atas) dan FPS/Latensi (kanan atas).
    const maxW = W * 0.165;
    const maxH = H * 0.295;
    const aspect = this.img.naturalWidth / this.img.naturalHeight;
    let drawH = maxH;
    let drawW = drawH * aspect;
    if (drawW > maxW) {
      drawW = maxW;
      drawH = drawW / aspect;
    }

    const feetY = H * 0.535;
    const leftX = W * 0.11;
    const rightX = W * 0.89;

    // Skala pop-in / pop-out yang luwes saat efek spesial baru terbuka atau tertutup.
    const popScale = hype || fever ? easeOutBack(visibility) : visibility;
    const alpha = Math.min(1, visibility * 1.35);

    // Arah flip kanan-kiri tiap ketukan dengan transisi putar halus (pseudo-3D flip)
    // di 18% awal ketukan agar gerak bolak-baliknya luwes, bukan patah.
    const targetDir = beatIdx % 2 === 0 ? 1 : -1;
    let flipScale = targetDir;
    const flipDur = 0.18;
    if (frac < flipDur) {
      const u = frac / flipDur; // 0 -> 1
      flipScale = -targetDir * Math.cos(u * Math.PI);
      if (Math.abs(flipScale) < 0.12) flipScale = (flipScale < 0 ? -1 : 1) * 0.12;
    }

    // Intensitas gerak (energi musik + bonus Hype & Fever).
    const intensity = fever ? 1.55 : isResult ? 1.2 : 1.05 + energy * 0.55;
    const hop = Math.sin(frac * Math.PI) * H * 0.023 * intensity;
    const impact = Math.pow(1 - frac, 3);
    const squash = impact * 0.095 * (fever ? 1.3 : 1.05);
    const stretch = Math.sin(frac * Math.PI) * 0.055 * intensity;
    const scaleY = (1 - squash + stretch) * popScale;
    const scaleXMag = (1 / Math.sqrt(Math.max(0.7, 1 - squash + stretch))) * popScale;

    // Ayunan miring kanan-kiri mengikuti arah tunjukan tangan maskot.
    const swayBase = targetDir * (0.12 + Math.sin(frac * Math.PI) * 0.06) * (fever ? 1.35 : 1.1);
    const missWobble = shake > 0 ? Math.sin(nowSec * 55) * shake * 0.28 : 0;

    // Maskot kiri & kanan (cermin simetris: ketukan 1 menunjuk keluar, ketukan 2 ke dalam).
    this.drawOne(ctx, {
      cx: leftX,
      feetY,
      drawW,
      drawH,
      dir: flipScale,
      scaleXMag,
      scaleY,
      hop,
      rot: swayBase + missWobble,
      energy,
      fever,
      alpha,
      nowSec,
      side: -1,
      hueShift: 0,
      beatPos,
    });

    this.drawOne(ctx, {
      cx: rightX,
      feetY,
      drawW,
      drawH,
      dir: -flipScale,
      scaleXMag,
      scaleY,
      hop,
      rot: -swayBase - missWobble,
      energy,
      fever,
      alpha,
      nowSec,
      side: 1,
      hueShift: 180,
      beatPos,
    });
  }

  /**
   * Gambar satu maskot lengkap dengan aura cahaya warna semangat & not musik melayang.
   * @param {CanvasRenderingContext2D} ctx
   * @param {any} o
   */
  drawOne(ctx, o) {
    const { cx, feetY, drawW, drawH, dir, scaleXMag, scaleY, hop, rot, energy, fever, alpha, nowSec, side, hueShift, beatPos } = o;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Bayangan lantai lembut di bawah kaki (mengecil saat maskot melompat).
    const shadowScale = Math.max(0.55, 1 - hop / (drawH * 0.35)) * Math.min(1, Math.abs(scaleY));
    ctx.fillStyle = fever ? "rgba(255, 212, 59, 0.32)" : "rgba(255, 120, 200, 0.24)";
    ctx.beginPath();
    ctx.ellipse(cx, feetY + 2, drawW * 0.34 * shadowScale, drawH * 0.045 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Aura penuh warna di belakang maskot yang berdenyut mengikuti beat & memanas saat Fever.
    const auraR = Math.max(drawW, drawH) * (fever ? 0.72 : 0.62 + energy * 0.14);
    const hueSpeed = fever ? 190 : 85;
    const hue = (nowSec * hueSpeed + hueShift) % 360;
    const auraAlpha = (fever ? 0.42 : 0.26 + energy * 0.2) * alpha;
    const g = ctx.createRadialGradient(cx, feetY - drawH * 0.45 - hop, auraR * 0.1, cx, feetY - drawH * 0.45 - hop, auraR);
    g.addColorStop(0, `hsla(${hue} 95% 65% / ${auraAlpha})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, feetY - drawH * 0.45 - hop, auraR, 0, Math.PI * 2);
    ctx.fill();

    // Transformasi berpusat di titik kaki (cx, feetY - hop) agar pijakan terasa natural.
    ctx.translate(cx, feetY - hop);
    ctx.rotate(rot);
    ctx.scale(dir * scaleXMag, scaleY);

    ctx.shadowColor = `hsl(${hue} 100% 65%)`;
    ctx.shadowBlur = fever ? 20 : 12 + energy * 8;

    ctx.drawImage(this.img, -drawW / 2, -drawH, drawW, drawH);
    ctx.restore();

    // Partikel simbol musik melayang (2 simbol saat Hype 10× combo, 3 simbol penuh saat Fever).
    const noteCount = fever ? PARTY_SYMBOLS.length : 2;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 ${Math.round(drawH * 0.13)}px system-ui, sans-serif`;
    for (let i = 0; i < noteCount; i++) {
      const phase = (beatPos * (fever ? 0.55 : 0.4) + i * (1 / noteCount) + (side > 0 ? 0.18 : 0)) % 1;
      const nx = cx + Math.sin((phase * 2 + i) * Math.PI) * drawW * 0.52;
      const ny = feetY - drawH * (0.25 + phase * 0.92);
      const a = Math.sin(phase * Math.PI) * alpha;
      const h = (nowSec * (fever ? 220 : 110) + hueShift + i * 120) % 360;
      ctx.globalAlpha = a * 0.95;
      ctx.fillStyle = `hsl(${h} 100% 72%)`;
      ctx.fillText(PARTY_SYMBOLS[i], nx, ny);
    }
    ctx.restore();
  }
}
