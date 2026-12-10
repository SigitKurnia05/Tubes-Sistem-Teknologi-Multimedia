/**
 * @file Pengendali efek parallax (hero, aset melody melayang, dan galeri panduan 5 jari scroll horizontal).
 *
 * Dirancang hemat CPU: loop requestAnimationFrame otomatis berhenti saat tidak ada
 * perubahan scroll/pointer sehingga tidak membebani FPS kamera & MediaPipe saat bermain.
 */

import { CONFIG } from "./config.js";

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const DESKTOP_BREAKPOINT = 900;

/**
 * Isi daftar kartu lagu di landing page yang langsung mengarah ke arena filter terpisah (`play.html`).
 */
function initLandingSongs() {
  const container = document.getElementById("landingSongs");
  if (!container) return;
  container.innerHTML = "";
  for (const song of CONFIG.SONGS) {
    const link = document.createElement("a");
    link.className = "landing-song-card";
    link.href = `play.html?song=${encodeURIComponent(song.id)}`;
    link.innerHTML = `
      <div>
        <div class="landing-song-title">♪ ${song.title}</div>
        <div class="landing-song-sub">${song.subtitle}</div>
      </div>
      <span class="landing-song-play">
        <svg class="btn-ico" width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4.75a1.25 1.25 0 0 1 1.9-1.07l11.5 7.25a1.25 1.25 0 0 1 0 2.14l-11.5 7.25A1.25 1.25 0 0 1 6 19.25V4.75Z" /></svg>
        <span>Mainkan</span>
      </span>
    `;
    container.appendChild(link);
  }
}

/**
 * Batasi angka agar selalu berada di rentang [min, max].
 * @param {number} v
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Inisialisasi seluruh efek parallax, galeri horizontal sticky, reveal, dan navigasi halus.
 */
export function initParallax() {
  const nav = document.getElementById("topNav");
  const hero = document.getElementById("hero");
  const heroBg = document.getElementById("heroBg");
  const heroContent = document.getElementById("heroContent");
  const floatLayers = [...document.querySelectorAll("[data-parallax]")];

  const hSection = document.getElementById("howto");
  const hTrack = document.getElementById("guideTrack");
  const hCards = [...document.querySelectorAll(".guide-card")];
  const hProgressTrack = document.getElementById("guideProgressTrack");
  const hProgressFill = document.getElementById("guideProgressFill");
  const hCounter = document.getElementById("guideCounter");
  const prevBtn = document.getElementById("guidePrev");
  const nextBtn = document.getElementById("guideNext");

  /** Nilai scroll & pointer yang dihaluskan (lerp) untuk gerak sinematik. */
  const state = {
    targetY: window.scrollY,
    smoothY: window.scrollY,
    mouseX: 0,
    mouseY: 0,
    smoothMx: 0,
    smoothMy: 0,
    maxTranslateX: 0,
    sectionTop: 0,
    scrollRange: 1,
    isHorizontalSticky: false,
    rafId: 0,
  };

  /**
   * Hitung ulang tinggi section sticky horizontal berdasarkan lebar total kartu vs viewport.
   */
  const measure = () => {
    if (!hSection || !hTrack) return;
    const isDesktop = window.innerWidth > DESKTOP_BREAKPOINT && !prefersReducedMotion;
    state.isHorizontalSticky = isDesktop;

    if (isDesktop) {
      const container = hTrack.parentElement;
      const visibleW = container ? container.clientWidth : window.innerWidth;
      state.maxTranslateX = Math.max(0, hTrack.scrollWidth - visibleW);
      // Ruang scroll vertikal = 1 viewport + jarak geser horizontal agar kecepatan terasa natural.
      const totalHeight = Math.round(window.innerHeight + state.maxTranslateX * 1.15);
      hSection.style.height = `${totalHeight}px`;
      state.sectionTop = Math.round(hSection.getBoundingClientRect().top + window.scrollY);
      state.scrollRange = Math.max(1, totalHeight - window.innerHeight);
    } else {
      hSection.style.height = "";
      hTrack.style.transform = "";
      state.maxTranslateX = 0;
      for (const card of hCards) {
        const img = card.querySelector("img");
        if (img) img.style.transform = "";
      }
    }
    requestTick();
  };

  /**
   * Perbarui seluruh transform parallax pada satu frame animasi.
   */
  const render = () => {
    state.rafId = 0;
    const ease = prefersReducedMotion ? 1 : 0.12;
    state.smoothY += (state.targetY - state.smoothY) * ease;
    state.smoothMx += (state.mouseX - state.smoothMx) * 0.08;
    state.smoothMy += (state.mouseY - state.smoothMy) * 0.08;

    const y = state.smoothY;
    const vh = window.innerHeight || 1;

    // 1) Status navbar kaca saat halaman mulai di-scroll.
    if (nav) nav.classList.toggle("is-scrolled", y > 40);

    // 2) Parallax Hero (latar gitaris + teks judul memudar naik).
    if (hero && !prefersReducedMotion) {
      const heroH = hero.offsetHeight || vh;
      const heroProg = clamp(y / heroH, 0, 1.2);
      if (heroBg) {
        const scale = 1.04 + heroProg * 0.14;
        const bgY = y * 0.34;
        heroBg.style.transform = `translate3d(${state.smoothMx * -10}px, ${bgY + state.smoothMy * -8}px, 0) scale(${scale})`;
      }
      if (heroContent) {
        heroContent.style.transform = `translate3d(0, ${y * 0.22}px, 0)`;
        heroContent.style.opacity = String(clamp(1 - heroProg * 1.35, 0, 1));
      }
    }

    // 3) Lapisan aset melody PNG melayang dengan kedalaman berbeda (scroll + pointer).
    if (!prefersReducedMotion) {
      for (const node of floatLayers) {
        const speedY = Number(node.dataset.speedY ?? 0.25);
        const speedX = Number(node.dataset.speedX ?? 0);
        const depthMouse = Number(node.dataset.mouse ?? 18);
        const baseRot = Number(node.dataset.rot ?? 0);
        const rotSpeed = Number(node.dataset.rotSpeed ?? 0);

        const parent = node.closest("section") || hero;
        const rect = parent ? parent.getBoundingClientRect() : { top: 0, height: vh };
        const rel = -rect.top; // posisi scroll relatif terhadap section induknya
        const tx = rel * speedX + state.smoothMx * depthMouse;
        const ty = rel * speedY + state.smoothMy * depthMouse;
        const rot = baseRot + rel * rotSpeed;
        node.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg)`;
      }
    }

    // 4) Galeri horizontal 5 jari (scroll vertikal -> geser ke samping).
    if (state.isHorizontalSticky && hTrack && state.maxTranslateX > 0) {
      const progress = clamp((y - state.sectionTop) / state.scrollRange, 0, 1);
      const tx = -progress * state.maxTranslateX;
      hTrack.style.transform = `translate3d(${tx.toFixed(1)}px, 0, 0)`;

      if (hProgressFill) {
        hProgressFill.style.transform = `scaleX(${Math.max(0.08, progress)})`;
      }
      if (hCounter && hCards.length) {
        const activeIdx = Math.min(hCards.length, Math.round(progress * (hCards.length - 1)) + 1);
        hCounter.textContent = `${String(activeIdx).padStart(2, "0")} / ${String(hCards.length).padStart(2, "0")}`;
      }
      if (prevBtn) prevBtn.disabled = progress <= 0.005;
      if (nextBtn) nextBtn.disabled = progress >= 0.995;

      // Parallax halus pada gambar di dalam tiap kartu saat meluncur ke samping.
      const vw = window.innerWidth || 1;
      for (const card of hCards) {
        const img = card.querySelector("img");
        if (!img) continue;
        const r = card.getBoundingClientRect();
        const centerOffset = clamp((r.left + r.width / 2 - vw / 2) / vw, -1, 1);
        img.style.transform = `translate3d(${(centerOffset * -18).toFixed(1)}px, 0, 0) scale(1.1)`;
      }
    }

    // Hentikan loop jika animasi sudah berhenti agar hemat baterai & FPS game tetap maksimal.
    const stillMoving =
      Math.abs(state.targetY - state.smoothY) > 0.35 ||
      Math.abs(state.mouseX - state.smoothMx) > 0.004 ||
      Math.abs(state.mouseY - state.smoothMy) > 0.004;

    if (stillMoving) {
      state.rafId = requestAnimationFrame(render);
    }
  };

  /** Jadwalkan satu frame update jika belum aktif. */
  const requestTick = () => {
    if (!state.rafId) state.rafId = requestAnimationFrame(render);
  };

  window.addEventListener(
    "scroll",
    () => {
      state.targetY = window.scrollY;
      requestTick();
    },
    { passive: true },
  );

  if (!prefersReducedMotion) {
    window.addEventListener(
      "pointermove",
      (e) => {
        // Hanya aktif saat berada di area landing/panduan (di atas stage game).
        if (window.scrollY > state.sectionTop + state.scrollRange + 200) return;
        state.mouseX = (e.clientX / (window.innerWidth || 1) - 0.5) * 2;
        state.mouseY = (e.clientY / (window.innerHeight || 1) - 0.5) * 2;
        requestTick();
      },
      { passive: true },
    );
  }

  window.addEventListener("resize", measure, { passive: true });
  if (hTrack && "ResizeObserver" in window) {
    new ResizeObserver(measure).observe(hTrack);
  }

  /**
   * Geser galeri panduan sebesar satu langkah kartu (mendukung desktop sticky maupun mobile scroll).
   * @param {number} dir -1 untuk kiri, +1 untuk kanan.
   */
  const nudgeGallery = (dir) => {
    if (!hCards.length) return;
    if (state.isHorizontalSticky && state.maxTranslateX > 0) {
      const step = state.scrollRange / Math.max(1, hCards.length - 1);
      const current = clamp(window.scrollY, state.sectionTop, state.sectionTop + state.scrollRange);
      const target = clamp(current + dir * step, state.sectionTop, state.sectionTop + state.scrollRange);
      window.scrollTo({ top: target, behavior: "smooth" });
    } else if (hTrack?.parentElement) {
      hTrack.parentElement.scrollBy({ left: dir * 340, behavior: "smooth" });
    }
  };

  prevBtn?.addEventListener("click", () => nudgeGallery(-1));
  nextBtn?.addEventListener("click", () => nudgeGallery(1));

  // Klik langsung pada rel progres untuk melompat mulus ke posisi kartu tertentu.
  hProgressTrack?.addEventListener("click", (e) => {
    if (!state.isHorizontalSticky || state.maxTranslateX <= 0) return;
    const rect = hProgressTrack.getBoundingClientRect();
    const ratio = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const target = state.sectionTop + ratio * state.scrollRange;
    window.scrollTo({ top: target, behavior: prefersReducedMotion ? "auto" : "smooth" });
  });

  // Perbarui indikator nomor kartu saat pengguna menggeser horizontal di layar kecil.
  hTrack?.parentElement?.addEventListener(
    "scroll",
    () => {
      if (state.isHorizontalSticky || !hCounter || !hCards.length) return;
      const scroller = hTrack.parentElement;
      const maxScroll = Math.max(1, scroller.scrollWidth - scroller.clientWidth);
      const progress = clamp(scroller.scrollLeft / maxScroll, 0, 1);
      const activeIdx = Math.min(hCards.length, Math.round(progress * (hCards.length - 1)) + 1);
      hCounter.textContent = `${String(activeIdx).padStart(2, "0")} / ${String(hCards.length).padStart(2, "0")}`;
    },
    { passive: true },
  );

  // Reveal halus saat elemen masuk layar.
  const revealItems = document.querySelectorAll("[data-reveal]");
  if ("IntersectionObserver" in window && !prefersReducedMotion) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12 },
    );
    revealItems.forEach((el) => io.observe(el));
  } else {
    revealItems.forEach((el) => el.classList.add("is-visible"));
  }

  // Smooth scroll untuk semua link internal (#hero, #howto, #songs).
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener("click", (e) => {
      const id = link.getAttribute("href");
      if (!id || id === "#") return;
      const target = document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      if (id === "#howto") measure();
      const top =
        id === "#howto" && state.isHorizontalSticky
          ? state.sectionTop
          : Math.round(target.getBoundingClientRect().top + window.scrollY);
      window.scrollTo({ top, behavior: prefersReducedMotion ? "auto" : "smooth" });
    });
  });

  measure();
  window.addEventListener("load", measure, { once: true });
}

initLandingSongs();
initParallax();
