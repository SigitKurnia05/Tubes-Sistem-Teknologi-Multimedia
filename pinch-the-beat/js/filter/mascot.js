/**
 * @file Maskot joget muter 360° (depan kiri -> hadap belakang -> depan kanan -> hadap belakang)
 * sinkron ketukan lagu (BPM + BeatAnalyzer) di sisi kiri & kanan luar jalur.
 * Maskot terbuka saat mencapai streak combo tanpa miss (MASCOT_COMBO_THRESHOLD, default 10×),
 * dan berpose heroik menghadap belakang (nunjuk bintang ✨) saat Fever Shockwave aktif.
 */
import { STATE } from "./tileEngine.js";

const PARTY_SYMBOLS = ["♪", "♫", "✦"];

/** Kurva pantulan lembut saat maskot muncul (0..1 -> 0..~1.12..1). */
function easeOutBack(x) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

/**
 * Siklus 4 pose 360°:
 *   0: depan (kiri)   -> 1: belakang (kanan)
 *   2: depan (kanan)  -> 3: belakang (kiri)
 */
const SPIN_POSES = [
  { isBack: false, dir: 1 },
  { isBack: true, dir: 1 },
  { isBack: false, dir: -1 },
  { isBack: true, dir: -1 },
];

export class MascotAnimator {
  /**
   * @param {string} frontSrc URL sprite tampak depan (kacamata hitam).
   * @param {string} [backSrc] URL sprite tampak belakang (pose heroik bintang ✨).
   */
  constructor(frontSrc, backSrc = "") {
    this.frontImg = new Image();
    this.frontReady = false;
    this.frontImg.onload = () => {
      this.frontReady = this.frontImg.naturalWidth > 0 && this.frontImg.naturalHeight > 0;
    };
    this.frontImg.onerror = () => {
      this.frontReady = false;
    };
    this.frontImg.src = frontSrc;

    this.backImg = null;
    this.backReady = false;
    if (backSrc) {
      this.backImg = new Image();
      this.backImg.onload = () => {
        this.backReady = this.backImg.naturalWidth > 0 && this.backImg.naturalHeight > 0;
      };
      this.backImg.onerror = () => {
        this.backReady = false;
      };
      this.backImg.src = backSrc;
    }
  }

  /** @returns {boolean} */
  get ready() {
    return this.frontReady;
  }

  /**
   * Gambar dua maskot (kiri & kanan luar area 4 jalur) yang joget muter 360° sinkron irama.
   * Tidak menggambar apa pun ketika `visibility <= 0.01` (belum mencapai 10× combo).
   * @param {CanvasRenderingContext2D} ctx
   * @param {{W:number, H:number, state:string, songTime:number, bpm:number, energy:number, fever:boolean, shieldActive?:boolean, hype:boolean, visibility:number, shake:number, nowSec:number}} p
   */
  draw(ctx, p) {
    if (!this.frontReady) return;
    const visibility = Math.max(0, Math.min(1, p.visibility ?? 0));
    if (visibility <= 0.01) return;

    const { W, H, state, songTime, bpm, energy, fever, shieldActive = false, hype, shake, nowSec } = p;
    const isPlaying = state === STATE.PLAYING;
    const isResult = state === STATE.RESULT;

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

    // Pilih pose & animasi putar 360° (tukar depan <-> belakang tepat di titik tipis scaleX = 0).
    let activeImg = this.frontImg;
    let flipScale = 1;
    let swayDir = 1;

    if (shieldActive && this.backReady) {
      // Momen power-up Fever Shockwave: langsung strike pose heroik belakang nunjuk bintang!
      activeImg = this.backImg;
      flipScale = 1;
      swayDir = 1;
    } else if (this.backReady) {
      const currIdx = ((beatIdx % 4) + 4) % 4;
      const prevIdx = ((currIdx - 1) + 4) % 4;
      const curr = SPIN_POSES[currIdx];
      const prev = SPIN_POSES[prevIdx];
      const spinDur = 0.22;
      if (frac < spinDur) {
        const u = frac / spinDur; // 0 -> 1
        if (u < 0.5) {
          // Putar menutup dari pose sebelumnya ke tepi tipis (1 -> 0)
          const w = Math.max(0.1, Math.cos(u * Math.PI));
          activeImg = prev.isBack ? this.backImg : this.frontImg;
          flipScale = prev.dir * w;
          swayDir = prev.dir;
        } else {
          // Putar membuka dari tepi tipis ke pose baru (0 -> 1)
          const w = Math.max(0.1, -Math.cos(u * Math.PI));
          activeImg = curr.isBack ? this.backImg : this.frontImg;
          flipScale = curr.dir * w;
          swayDir = curr.dir;
        }
      } else {
        activeImg = curr.isBack ? this.backImg : this.frontImg;
        flipScale = curr.dir;
        swayDir = curr.dir;
      }
    } else {
      // Fallback bila sprite belakang belum siap: flip kanan-kiri halus.
      const targetDir = beatIdx % 2 === 0 ? 1 : -1;
      swayDir = targetDir;
      const flipDur = 0.18;
      if (frac < flipDur) {
        const u = frac / flipDur;
        flipScale = -targetDir * Math.cos(u * Math.PI);
        if (Math.abs(flipScale) < 0.12) flipScale = (flipScale < 0 ? -1 : 1) * 0.12;
      } else {
        flipScale = targetDir;
      }
    }

    // Ukuran & posisi di kedua kotak sisi luar 4 jalur (area jalur = 0.22..0.78 W).
    const maxW = W * 0.165;
    const maxH = H * 0.295;
    const aspect = activeImg.naturalWidth / activeImg.naturalHeight;
    let drawH = maxH;
    let drawW = drawH * aspect;
    if (drawW > maxW) {
      drawW = maxW;
      drawH = drawW / aspect;
    }

    const feetY = H * 0.535;
    const leftX = W * 0.11;
    const rightX = W * 0.89;

    // Skala pop-in / pop-out yang luwes saat efek spesial terbuka atau tertutup.
    const popScale = hype || fever ? easeOutBack(visibility) : visibility;
    const alpha = Math.min(1, visibility * 1.35);

    // Intensitas gerak (energi musik + bonus Hype, Fever, & Shield power-up).
    const intensity = shieldActive ? 1.7 : fever ? 1.55 : isResult ? 1.2 : 1.05 + energy * 0.55;
    const hop = Math.sin(frac * Math.PI) * H * 0.023 * intensity;
    const impact = Math.pow(1 - frac, 3);
    const squash = impact * 0.095 * (fever ? 1.3 : 1.05);
    const stretch = Math.sin(frac * Math.PI) * 0.055 * intensity;
    const scaleY = (1 - squash + stretch) * popScale;
    const scaleXMag = (1 / Math.sqrt(Math.max(0.7, 1 - squash + stretch))) * popScale;

    const swayBase = swayDir * (0.11 + Math.sin(frac * Math.PI) * 0.055) * (fever ? 1.3 : 1.05);
    const missWobble = shake > 0 ? Math.sin(nowSec * 55) * shake * 0.28 : 0;

    // Maskot kiri & maskot kanan (cermin simetris saling berbalasan).
    this.drawOne(ctx, {
      img: activeImg,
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
      shieldActive,
      alpha,
      nowSec,
      side: -1,
      hueShift: 0,
      beatPos,
    });

    this.drawOne(ctx, {
      img: activeImg,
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
      shieldActive,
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
    const { img, cx, feetY, drawW, drawH, dir, scaleXMag, scaleY, hop, rot, energy, fever, shieldActive, alpha, nowSec, side, hueShift, beatPos } = o;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Bayangan lantai lembut di bawah kaki.
    const shadowScale = Math.max(0.55, 1 - hop / (drawH * 0.35)) * Math.min(1, Math.abs(scaleY));
    ctx.fillStyle = fever ? "rgba(255, 212, 59, 0.32)" : "rgba(255, 120, 200, 0.24)";
    ctx.beginPath();
    ctx.ellipse(cx, feetY + 2, drawW * 0.34 * shadowScale, drawH * 0.045 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Aura penuh warna di belakang maskot (emas menyala saat Fever Shockwave!).
    const auraR = Math.max(drawW, drawH) * (shieldActive ? 0.85 : fever ? 0.72 : 0.62 + energy * 0.14);
    const hueSpeed = fever ? 190 : 85;
    const hue = shieldActive ? 48 : (nowSec * hueSpeed + hueShift) % 360;
    const auraAlpha = (shieldActive ? 0.55 : fever ? 0.42 : 0.26 + energy * 0.2) * alpha;
    const g = ctx.createRadialGradient(cx, feetY - drawH * 0.45 - hop, auraR * 0.1, cx, feetY - drawH * 0.45 - hop, auraR);
    g.addColorStop(0, `hsla(${hue} 98% 66% / ${auraAlpha})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, feetY - drawH * 0.45 - hop, auraR, 0, Math.PI * 2);
    ctx.fill();

    // Transformasi berpusat di titik kaki (cx, feetY - hop).
    ctx.translate(cx, feetY - hop);
    ctx.rotate(rot);
    ctx.scale(dir * scaleXMag, scaleY);

    ctx.shadowColor = shieldActive ? "#ffd43b" : `hsl(${hue} 100% 65%)`;
    ctx.shadowBlur = shieldActive ? 26 : fever ? 20 : 12 + energy * 8;

    ctx.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
    ctx.restore();

    // Partikel simbol musik melayang.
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
