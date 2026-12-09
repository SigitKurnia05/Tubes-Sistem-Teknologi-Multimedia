/**
 * @file Efek visual sementara: partikel spark, teks judgement, flash jalur,
 * cincin beat, dan guncangan layar saat miss.
 * PIC: Anggota 2.
 */

/** Batas partikel aktif agar FPS tetap stabil 60 FPS. */
const MAX_PARTICLES = 220;

export class EffectSystem {
  constructor() {
    /** @type {{x:number,y:number,vx:number,vy:number,life:number,max:number,color:string,size:number}[]} */
    this.particles = [];
    /** @type {{x:number,y:number,text:string,color:string,life:number}[]} */
    this.popups = [];
    /** Intensitas flash per jalur 0..1. */
    this.laneFlash = [0, 0, 0, 0];
    /** Warna flash per jalur. */
    this.laneFlashColor = ["#fff", "#fff", "#fff", "#fff"];
    /** @type {{life:number}[]} cincin yang mengembang setiap ketukan musik */
    this.rings = [];
    this.shake = 0;
  }

  /** Hapus semua efek yang sedang berjalan (dipakai saat mulai ulang / kembali ke menu). */
  clear() {
    this.particles = [];
    this.popups = [];
    this.rings = [];
    this.laneFlash.fill(0);
    this.shake = 0;
  }

  /**
   * Ledakan partikel di sebuah titik (posisi piksel).
   * @param {number} x
   * @param {number} y
   * @param {string} color
   * @param {number} count
   */
  burst(x, y, color, count = 24) {
    for (let i = 0; i < count && this.particles.length < MAX_PARTICLES; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 150 + Math.random() * 350;
      const max = 0.4 + Math.random() * 0.4;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 120,
        life: max, max, color,
        size: 2 + Math.random() * 4,
      });
    }
  }

  /**
   * Teks melayang (PERFECT / GOOD / MISS).
   * @param {number} x
   * @param {number} y
   * @param {string} text
   * @param {string} color
   */
  popup(x, y, text, color) {
    this.popups.push({ x, y, text, color, life: 0.7 });
  }

  /**
   * Kilatan pada satu jalur.
   * @param {number} lane
   * @param {string} color
   * @param {number} strength 0..1
   */
  flash(lane, color, strength = 1) {
    this.laneFlash[lane] = Math.max(this.laneFlash[lane], strength);
    this.laneFlashColor[lane] = color;
  }

  /** Cincin denyut saat ketukan musik terdeteksi. */
  beatRing() {
    this.rings.push({ life: 0.6 });
  }

  /** Guncangan layar singkat (miss). */
  miss() {
    this.shake = 1;
  }

  /**
   * Majukan semua efek sebesar dt detik.
   * @param {number} dt
   */
  update(dt) {
    let pw = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 600 * dt; // gravitasi
      this.particles[pw++] = p;
    }
    this.particles.length = pw;

    let tw = 0;
    for (let i = 0; i < this.popups.length; i++) {
      const t = this.popups[i];
      t.life -= dt;
      if (t.life <= 0) continue;
      t.y -= 60 * dt;
      this.popups[tw++] = t;
    }
    this.popups.length = tw;

    let rw = 0;
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life > 0) this.rings[rw++] = r;
    }
    this.rings.length = rw;

    for (let i = 0; i < 4; i++) {
      this.laneFlash[i] = Math.max(0, this.laneFlash[i] - dt * 4);
    }
    this.shake = Math.max(0, this.shake - dt * 5);
  }

  /**
   * Gambar partikel dan popup.
   * @param {CanvasRenderingContext2D} ctx
   */
  drawParticles(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter"; // partikel yang bertumpuk jadi lebih terang
    for (const p of this.particles) {
      ctx.globalAlpha = p.life / p.max;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.textAlign = "center";
    ctx.font = "bold 34px system-ui, sans-serif";
    for (const t of this.popups) {
      ctx.globalAlpha = Math.min(1, t.life / 0.3);
      ctx.fillStyle = t.color;
      ctx.strokeStyle = "rgba(0,0,0,0.7)";
      ctx.lineWidth = 5;
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.restore();
  }
}
