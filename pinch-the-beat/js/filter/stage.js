/**
 * @file Modul panggung: lapisan visual "heboh" yang berdiri sendiri.
 *
 * Isi:
 *   1. Lampu sorot panggung yang mengikuti jari setiap kali menjepit.
 *   2. Simfoni partikel: naik tingkat mengikuti combo, hujan partikel saat Fever.
 *   3. Guncangan musik: kamera berdenyut mengikuti energi bass.
 *   4. Sapuan cahaya diagonal dan tulisan FEVER saat Fever Mode.
 *
 * Modul ini tidak mengubah EffectSystem maupun OverlayRenderer milik anggota lain;
 * ia hanya dipanggil dari main.js dan menggambar setelah renderer selesai.
 *
 * @module filter/stage
 */

/** Batas partikel; cukup rapat agar terasa meriah tetapi FPS tetap terjaga 60 FPS. */
const MAX_STAGE_PARTICLES = 140;

/** Tingkat kemeriahan berdasarkan combo. Teks dalam bahasa Inggris agar netral. */
const COMBO_TIERS = [
  { at: 50, label: "AMAZING!", burst: 46, hue: 45 },
  { at: 25, label: "GREAT!", burst: 30, hue: 190 },
  { at: 10, label: "NICE!", burst: 18, hue: 140 },
];

/**
 * Maskot penyemangat digambar manual dengan canvas (bukan font emoji), supaya
 * tampil sebagai karakter hewan dengan animasi sungguhan: melompat, mengepak,
 * berkedip, dan ekspresi yang berubah saat combo naik.
 */
const MASCOT_KINDS = ["fox", "cat", "frog", "bird", "bunny"];

/** Palet warna tiap maskot: badan, aksen, dan bagian dalam telinga. */
const MASCOT_PALETTE = {
  fox:   { body: "#e8763a", light: "#ffd9b8", dark: "#2b1608", accent: "#ffffff" },
  cat:   { body: "#7f8c9b", light: "#e8eef4", dark: "#1e2530", accent: "#ff9bb3" },
  frog:  { body: "#4fae4f", light: "#a8e6a8", dark: "#123a12", accent: "#ffffff" },
  bird:  { body: "#f2c33c", light: "#fff3c4", dark: "#3a2a06", accent: "#ff7a3d" },
  bunny: { body: "#f3f0ea", light: "#ffffff", dark: "#4a4038", accent: "#ffb3c6" },
};

export class Stage {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {typeof import("../config.js").CONFIG} cfg
   */
  constructor(canvas, cfg) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.cfg = cfg;

    /** @type {{lane:number,life:number,max:number}[]} sorotan aktif per pinch */
    this.spotlights = [];
    /** @type {{x:number,y:number,vx:number,vy:number,life:number,max:number,hue:number,r:number}[]} */
    this.particles = [];
    /** @type {{text:string,hue:number,life:number}[]} */
    this.banners = [];
    /** @type {{kind:string,x:number,y:number,vy:number,life:number,max:number,scale:number,rot:number,spin:number,blink:number,wobble:number}[]} */
    this.mascots = [];
    this.beatPulse = 0;
    this.feverFlash = 0;
    this._lastCombo = 0;
    this._rainAcc = 0;
    this._mascotIdx = 0;
  }

  /** Lebar kanvas. */
  get W() {
    return this.canvas.width;
  }

  /** Tinggi kanvas. */
  get H() {
    return this.canvas.height;
  }

  /** Bersihkan semua efek (mulai ulang / kembali ke menu). */
  clear() {
    this.spotlights = [];
    this.particles = [];
    this.banners = [];
    this.mascots = [];
    this.beatPulse = 0;
    this.feverFlash = 0;
    this._lastCombo = 0;
    this._rainAcc = 0;
    this._mascotIdx = 0;
  }

  /**
   * Panggil saat sebuah jalur berhasil dijepit tepat waktu.
   * @param {number} lane 0..3
   * @param {number} combo combo saat ini
   * @param {boolean} fever sedang Fever Mode
   * @param {{x:number,y:number}} pad posisi bantalan di layar
   */
  onHit(lane, combo, fever, pad) {
    // 1) Lampu sorot dari atas menuju bantalan jalur yang ditekan.
    this.spotlights.push({ lane, life: 0.45, max: 0.45, x: pad.x, y: pad.y });

    // 2) Naikkan tingkat kemeriahan setiap kelipatan combo.
    const tier = COMBO_TIERS.find((c) => combo >= c.at);
    const prevTier = COMBO_TIERS.find((c) => this._lastCombo >= c.at);
    if (tier && tier !== prevTier) {
      this.banners.push({ text: tier.label, hue: tier.hue, life: 1.1 });
      this.burst(pad.x, pad.y, tier.hue, tier.burst, fever);
      this.spawnMascot(pad.x, pad.y - 120, false);
    }
    this._lastCombo = combo;

    // 2b) Penyemangat tiap 10 combo: hewan atau tokoh orang melompat dari bawah.
    if (combo > 0 && combo % 10 === 0) {
      this.spawnMascot(
        this.W * (0.15 + Math.random() * 0.7),
        this.H + 40,
        true,
      );
    }

    // 3) Partikel mengikuti warna jalur; Fever menambah jumlah dan kecepatan.
    const hue = [350, 210, 135, 265][lane] ?? 200;
    this.burst(pad.x, pad.y, hue, fever ? 26 : 12, fever);
  }

  /**
   * Munculkan maskot penyemangat (hewan atau tokoh orang).
   * @param {number} x
   * @param {number} y
   * @param {boolean} fromBottom true = melompat naik dari bawah layar
   */
  spawnMascot(x, y, fromBottom) {
    // Pilih karakter hewan secara bergiliran agar semua jenis muncul.
    const kind = MASCOT_KINDS[this._mascotIdx % MASCOT_KINDS.length];
    this._mascotIdx++;
    const max = fromBottom ? 1.7 : 1.2;
    this.mascots.push({
      kind,
      x,
      y: fromBottom ? this.H + 60 : y,
      vy: fromBottom ? -560 : -200,
      life: max,
      max,
      scale: fromBottom ? 1.0 + Math.random() * 0.5 : 0.8 + Math.random() * 0.35,
      rot: 0,
      spin: (Math.random() - 0.5) * 0.8,
      blink: 0,
      wobble: Math.random() * Math.PI * 2,
    });
    // batasi agar tidak menumpuk
    if (this.mascots.length > 8) this.mascots.shift();
  }

  /**
   * Ledakan partikel.
   * @param {number} x
   * @param {number} y
   * @param {number} hue
   * @param {number} count
   * @param {boolean} fever
   */
  burst(x, y, hue, count, fever = false) {
    for (let i = 0; i < count && this.particles.length < MAX_STAGE_PARTICLES; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (fever ? 260 : 170) + Math.random() * 380;
      const max = 0.5 + Math.random() * 0.7;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 140,
        life: max, max,
        hue: hue + (Math.random() * 40 - 20),
        r: 1.5 + Math.random() * 3.5,
      });
    }
  }

  /**
   * Warnai tepi layar sebentar (dipakai saat Fever aktif atau gauge penuh).
   * @param {number} strength 0..1
   */
  flashFever(strength = 1) {
    this.feverFlash = Math.max(this.feverFlash, strength);
  }

  /**
   * Majukan efek. Dipanggil setiap frame.
   * @param {number} dt detik
   * @param {{energy:number,isBeat:boolean}} beat
   * @param {boolean} fever
   */
  update(dt, beat, fever) {
    if (beat?.isBeat) this.beatPulse = 1;
    this.beatPulse = Math.max(0, this.beatPulse - dt * 3.2);

    let sw = 0;
    for (let i = 0; i < this.spotlights.length; i++) {
      const s = this.spotlights[i];
      s.life -= dt;
      if (s.life > 0) this.spotlights[sw++] = s;
    }
    this.spotlights.length = sw;

    let pw = 0;
    const vxDecay = 1 - 0.8 * dt;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 520 * dt;
      p.vx *= vxDecay;
      this.particles[pw++] = p;
    }
    this.particles.length = pw;

    let bw = 0;
    for (let i = 0; i < this.banners.length; i++) {
      const b = this.banners[i];
      b.life -= dt;
      if (b.life > 0) this.banners[bw++] = b;
    }
    this.banners.length = bw;

    // Gerak maskot: melompat dengan gravitasi dan berputar sedikit.
    let mw = 0;
    for (let i = 0; i < this.mascots.length; i++) {
      const m = this.mascots[i];
      m.life -= dt;
      if (m.life <= 0) continue;
      m.x += Math.sin(m.life * 6) * 40 * dt;
      m.y += m.vy * dt;
      m.vy += 780 * dt;
      m.rot += m.spin * dt;
      this.mascots[mw++] = m;
    }
    this.mascots.length = mw;

    // Hujan partikel dari atas selama Fever.
    if (fever) {
      this._rainAcc += dt;
      while (this._rainAcc > 0.035) {
        this._rainAcc -= 0.035;
        if (this.particles.length < MAX_STAGE_PARTICLES) {
          this.particles.push({
            x: Math.random() * this.W,
            y: -10,
            vx: (Math.random() - 0.5) * 60,
            vy: 120 + Math.random() * 260,
            life: 1.6, max: 1.6,
            hue: Math.random() * 360,
            r: 1.5 + Math.random() * 3,
          });
        }
      }
    } else {
      this._rainAcc = 0;
    }

    this.feverFlash = Math.max(0, this.feverFlash - dt * 2.2);
  }

  /**
   * Denyut kamera mengikuti energi musik (0..1). Dipakai renderer sebagai skala.
   * @param {number} energy
   * @returns {number} faktor skala 1.00 .. 1.02
   */
  cameraZoom(energy) {
    return 1 + Math.min(0.02, energy * 0.012 + this.beatPulse * 0.008);
  }

  /**
   * Gambar seluruh lapisan panggung. Dipanggil SETELAH renderer utama.
   * @param {number} t waktu sekarang (detik)
   * @param {{energy:number}} beat
   * @param {boolean} fever
   */
  draw(t, beat, fever) {
    const { ctx } = this;
    if (!ctx) return;

    this.drawSpotlights(t);
    this.drawParticles();
    this.drawShine(t, beat, fever);
    this.drawMascots(t);
    this.drawBanners();
    if (this.feverFlash > 0) this.drawFeverEdge();
  }

  /** Maskot penyemangat yang digambar manual, dengan kedip dan goyangan. */
  drawMascots(t) {
    const { ctx } = this;
    const nowMs = t * 1000;
    for (const m of this.mascots) {
      const k = m.life / m.max;                 // 1 -> 0
      const alpha = Math.min(1, k * 2.5);       // memudar di akhir
      const s = m.scale;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(m.x, m.y);
      ctx.rotate(m.rot + Math.sin(m.wobble + nowMs / 260) * 0.12);

      // halo di belakang
      const halo = ctx.createRadialGradient(0, 0, 30 * s, 0, 0, 110 * s);
      halo.addColorStop(0, "rgba(255,255,255,0.20)");
      halo.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 110 * s, 0, Math.PI * 2);
      ctx.fill();

      ctx.scale(s, s);
      this.drawMascotShape(ctx, m.kind, k, nowMs);
      ctx.restore();
    }
  }

  /**
   * Gambar satu karakter hewan. Semua bentuk dibuat dari path, tanpa aset.
   * @param {CanvasRenderingContext2D} ctx
   * @param {string} kind fox | cat | frog | bird | bunny
   * @param {number} k sisa umur 0..1
   * @param {number} [nowMs]
   */
  drawMascotShape(ctx, kind, k, nowMs = performance.now()) {
    const p = MASCOT_PALETTE[kind] || MASCOT_PALETTE.fox;
    const blink = Math.sin(nowMs / 190) > 0.94 ? 0.15 : 1;
    const mouthOpen = 0.35 + 0.35 * Math.abs(Math.sin(nowMs / 150));

    // --- telinga / sayap / tanduk sesuai jenis
    ctx.fillStyle = p.body;
    if (kind === "fox" || kind === "cat") {
      const tall = kind === "fox" ? 46 : 38;
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sx * 14, -26);
        ctx.lineTo(sx * 34, -26 - tall);
        ctx.lineTo(sx * 40, -20);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = p.accent;
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sx * 20, -30);
        ctx.lineTo(sx * 30, -26 - tall * 0.62);
        ctx.lineTo(sx * 33, -24);
        ctx.closePath();
        ctx.fill();
      }
    } else if (kind === "bunny") {
      ctx.fillStyle = p.body;
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(sx * 16, -66, 11, 42, sx * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = p.accent;
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(sx * 16, -66, 5, 30, sx * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === "bird") {
      // jambul
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.moveTo(-6, -34);
      ctx.lineTo(4, -66);
      ctx.lineTo(12, -32);
      ctx.closePath();
      ctx.fill();
    }

    // --- kepala
    ctx.fillStyle = p.body;
    ctx.beginPath();
    if (kind === "frog") {
      ctx.ellipse(0, 0, 52, 40, 0, 0, Math.PI * 2);
    } else if (kind === "bird") {
      ctx.arc(0, 0, 42, 0, Math.PI * 2);
    } else {
      ctx.ellipse(0, 0, 46, 42, 0, 0, Math.PI * 2);
    }
    ctx.fill();

    // --- moncong / pipi terang
    ctx.fillStyle = p.light;
    ctx.beginPath();
    ctx.ellipse(0, 14, 26, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    // --- mata
    const eyeY = kind === "frog" ? -14 : -6;
    const eyeX = kind === "frog" ? 24 : 17;
    const eyeR = kind === "frog" ? 14 : 8;
    for (const sx of [-1, 1]) {
      // bola mata
      ctx.fillStyle = p.dark;
      ctx.beginPath();
      ctx.ellipse(sx * eyeX, eyeY, eyeR, eyeR * blink, 0, 0, Math.PI * 2);
      ctx.fill();
      // kilau
      if (blink > 0.5) {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(sx * eyeX + eyeR * 0.35, eyeY - eyeR * 0.35, eyeR * 0.32, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // --- hidung
    if (kind === "fox" || kind === "cat" || kind === "bunny") {
      ctx.fillStyle = kind === "bunny" ? p.accent : p.dark;
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(-6, 0);
      ctx.lineTo(6, 0);
      ctx.closePath();
      ctx.fill();
    }

    // --- mulut terbuka (seolah bersorak)
    ctx.fillStyle = kind === "bird" ? p.accent : "#7a2333";
    ctx.beginPath();
    ctx.ellipse(0, 22, 11, 8 * mouthOpen + 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // --- paruh burung
    if (kind === "bird") {
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.moveTo(-8, 10);
      ctx.lineTo(8, 10);
      ctx.lineTo(0, 28);
      ctx.closePath();
      ctx.fill();
    }

    // --- kumis untuk kucing
    if (kind === "cat") {
      ctx.strokeStyle = p.light;
      ctx.lineWidth = 2.5;
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(sx * 22, 12 + i * 5);
          ctx.lineTo(sx * 46, 8 + i * 9);
          ctx.stroke();
        }
      }
    }

    // --- cincin denyut saat mendekati akhir umur
    if (k < 0.45) {
      const r = 70 + (0.45 - k) * 220;
      ctx.strokeStyle = `rgba(255,255,255,${(k / 0.45) * 0.5})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  /** Lampu sorot kerucut dari atas layar ke bantalan. */
  drawSpotlights(t) {
    const { ctx, W, H } = this;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const s of this.spotlights) {
      const k = s.life / s.max;          // 1 -> 0
      const alpha = 0.30 * k;
      const topX = W / 2 + (s.x - W / 2) * 0.35;
      const widen = 60 + (1 - k) * 90;
      const g = ctx.createLinearGradient(topX, 0, s.x, s.y);
      const hue = [350, 210, 135, 265][s.lane] ?? 200;
      g.addColorStop(0, `hsla(${hue} 95% 70% / ${alpha})`);
      g.addColorStop(1, `hsla(${hue} 95% 60% / 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(topX - 24, 0);
      ctx.lineTo(topX + 24, 0);
      ctx.lineTo(s.x + widen, s.y);
      ctx.lineTo(s.x - widen, s.y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /** Partikel simfoni. */
  drawParticles() {
    const { ctx } = this;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const p of this.particles) {
      const a = p.life / p.max;
      ctx.globalAlpha = Math.max(0, Math.min(1, a));
      ctx.fillStyle = `hsl(${p.hue} 95% 68%)`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Sapuan cahaya diagonal yang bergerak mengikuti energi musik.
   * Memberi kesan panggung orkestra yang bergelombang, bukan layar statis.
   */
  drawShine(t, beat, fever) {
    const { ctx, W, H } = this;
    const e = beat?.energy ?? 0;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const bands = 3;
    const baseAlpha = 0.025 + e * 0.045;
    for (let i = 0; i < bands; i++) {
      const phase = (t * (0.12 + i * 0.05) + i / bands) % 1;
      const x = phase * (W + 400) - 200;
      const width = 110 + e * 140;
      const hue = fever ? (t * 120 + i * 60) % 360 : 205 + i * 18;
      ctx.fillStyle = `hsla(${hue} 90% 75% / ${baseAlpha})`;
      ctx.beginPath();
      ctx.moveTo(x - width, 0);
      ctx.lineTo(x + width * 0.4, 0);
      ctx.lineTo(x + width, H);
      ctx.lineTo(x - width * 0.4, H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /** Tulisan tingkat combo (NICE! / GREAT! / AMAZING!). */
  drawBanners() {
    const { ctx, W, H } = this;
    ctx.save();
    ctx.textAlign = "center";
    for (const b of this.banners) {
      const k = 1 - b.life / 1.1;              // 0 -> 1
      const scale = 1 + k * 0.45;
      const alpha = Math.max(0, 1 - k * 1.1);
      ctx.save();
      ctx.globalAlpha = alpha;
      // Ditempatkan di 42% tinggi layar: di bawah area judul, di atas jalur
      // permainan, supaya tidak menutupi HUD dan jalur.
      ctx.translate(W / 2, H * 0.42);
      ctx.scale(scale, scale);
      ctx.font = "bold 64px system-ui, sans-serif";
      ctx.lineWidth = 8;
      ctx.strokeStyle = "rgba(0,0,0,0.65)";
      ctx.strokeText(b.text, 0, 0);
      ctx.fillStyle = `hsl(${b.hue} 95% 68%)`;
      ctx.fillText(b.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  /** Tepi layar menyala saat Fever. */
  drawFeverEdge() {
    const { ctx, W, H } = this;
    const a = this.feverFlash * 0.55;
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.85);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(255, 214, 59, ${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
}
