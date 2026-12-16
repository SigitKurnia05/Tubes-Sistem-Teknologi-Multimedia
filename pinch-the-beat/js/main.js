/**
 * @file Entry point: inisialisasi semua modul dan main loop.
 *
 * Pipeline per frame:
 *   kamera -> MediaPipe 21 landmark -> PinchDetector (d_norm pad-to-pad + hysteresis + lock)
 *          -> PalmGestureDetector (open palm)
 *   AudioEngine.getSongTime() -> TileEngine (hit-window, hold, skor, auto-miss, Fever)
 *   AnalyserNode -> BeatAnalyzer (energi + onset)
 *   -> EffectSystem + OverlayRenderer + Stage (canvas) -> Recorder (canvas + audio)
 */
import { CONFIG } from "./config.js";
import { FrameClock, openCamera } from "./tracking/camera.js";
import { HandTracker } from "./tracking/handTracker.js";
import { PinchDetector } from "./tracking/pinchDetector.js";
import { PalmGestureDetector } from "./tracking/gestureDetector.js";
import { LANE_FINGER_TIPS } from "./tracking/geometry.js";
import { AudioEngine } from "./audio/audioEngine.js";
import { BeatAnalyzer } from "./audio/beatAnalyzer.js";
import { STATE, TileEngine, parseBeatmap } from "./filter/tileEngine.js";
import { EffectSystem } from "./filter/effects.js";
import { OverlayRenderer } from "./filter/overlayRenderer.js";
import { Stage } from "./filter/stage.js";
import { Recorder } from "./recorder/recorder.js";
import { PerfMonitor } from "./utils/perfMonitor.js";

/** Salinan konfigurasi yang boleh diubah saat runtime (kalibrasi INPUT_OFFSET). */
const cfg = { ...CONFIG };

const LS_OFFSET_KEY = "ptb_input_offset";
const LS_VOLUME_KEY = "ptb_volume";
const LS_SCORES_KEY = "ptb_highscores";

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* abaikan jika storage diblokir */
  }
}

const savedOffset = readStorage(LS_OFFSET_KEY, null);
if (Number.isFinite(savedOffset)) {
  cfg.INPUT_OFFSET = Math.max(-0.3, Math.min(0.5, savedOffset));
}
let savedVolume = readStorage(LS_VOLUME_KEY, 1);
savedVolume = Number.isFinite(savedVolume) ? Math.max(0, Math.min(1, savedVolume)) : 1;
/** @type {Record<string, {score:number, accuracy:number, grade:string}>} */
const highScores = readStorage(LS_SCORES_KEY, {}) || {};

const el = {
  video: /** @type {HTMLVideoElement} */ (document.getElementById("cam")),
  canvas: /** @type {HTMLCanvasElement} */ (document.getElementById("stage")),
  startBtn: document.getElementById("startBtn"),
  playActionBtn: document.getElementById("playActionBtn"),
  pauseBtn: document.getElementById("pauseBtn"),
  recBtn: document.getElementById("recBtn"),
  restartBtn: document.getElementById("restartBtn"),
  menuBtn: document.getElementById("menuBtn"),
  volWrap: document.getElementById("volWrap"),
  volSlider: /** @type {HTMLInputElement | null} */ (document.getElementById("volSlider")),
  songCards: document.getElementById("songCards"),
  songSelect: /** @type {HTMLSelectElement} */ (document.getElementById("songSelect")),
  intro: document.getElementById("intro"),
  status: document.getElementById("status"),
};

if (el.volSlider) {
  el.volSlider.value = String(Math.round(savedVolume * 100));
}

/** Lagu yang sedang dipilih (bisa diawali lewat `?song=<id>` dari landing page). */
const initialSongId = new URLSearchParams(window.location.search).get("song");
let selectedSong = cfg.SONGS.find((s) => s.id === initialSongId) ?? cfg.SONGS[0];

/** Isi kartu pilihan lagu di layar intro & dropdown di toolbar dari CONFIG.SONGS. */
function initSongSelector() {
  el.songCards.innerHTML = "";
  el.songSelect.innerHTML = "";
  for (const song of cfg.SONGS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "song-card";
    btn.dataset.songId = song.id;
    btn.setAttribute("role", "radio");
    btn.innerHTML = `<span class="song-card-head"><span class="song-card-title">♪ ${song.title}</span><span class="eq-bars" aria-hidden="true"><i></i><i></i><i></i></span></span><span class="song-card-sub">${song.subtitle}</span><span class="song-card-best" hidden></span>`;
    btn.addEventListener("click", () => {
      selectedSong = song;
      syncSongUi();
    });
    el.songCards.appendChild(btn);

    const opt = document.createElement("option");
    opt.value = song.id;
    opt.textContent = `♪ ${song.title}`;
    el.songSelect.appendChild(opt);
  }
  refreshSongCardBadges();
  syncSongUi();
}

/** Perbarui badge rekor terbaik di kartu pilihan lagu. */
function refreshSongCardBadges() {
  for (const card of el.songCards.querySelectorAll(".song-card")) {
    const badge = card.querySelector(".song-card-best");
    if (!badge) continue;
    const rec = highScores[card.dataset.songId];
    if (rec?.score > 0) {
      badge.textContent = `★ ${rec.score} (${rec.grade})`;
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }
  }
}

/** Sinkronkan tampilan pilihan lagu antara kartu intro dan dropdown toolbar. */
function syncSongUi() {
  for (const card of el.songCards.querySelectorAll(".song-card")) {
    const active = card.dataset.songId === selectedSong.id;
    card.classList.toggle("active", active);
    card.setAttribute("aria-checked", String(active));
  }
  el.songSelect.value = selectedSong.id;
}

/**
 * Muat beatmap lagu terpilih; jika tidak ditemukan, pakai beatmap dummy.
 * @param {string} [beatmapUrl]
 * @returns {Promise<import("./filter/tileEngine.js").Note[]>}
 */
async function loadBeatmap(beatmapUrl = cfg.BEATMAP_URL) {
  for (const url of [beatmapUrl, cfg.BEATMAP_FALLBACK_URL]) {
    try {
      const res = await fetch(url);
      if (res.ok) return parseBeatmap(await res.json());
    } catch {
      /* coba URL berikutnya */
    }
  }
  throw new Error("Beatmap tidak ditemukan.");
}

/**
 * Tampilkan pesan status di bawah tombol mulai.
 * @param {string} msg
 */
function setStatus(msg) {
  el.status.textContent = msg;
}

/**
 * Inisialisasi aplikasi. Dipanggil dari klik tombol karena AudioContext dan
 * izin kamera memerlukan interaksi pengguna.
 */
async function boot() {
  el.startBtn.disabled = true;
  const audio = new AudioEngine({
    echoDelaySec: selectedSong.echoDelaySec ?? cfg.FEVER_ECHO_DELAY,
    gain: selectedSong.gain ?? 1,
  });
  audio.createContext(); // harus sinkron di dalam handler klik
  audio.setMasterVolume(savedVolume);

  try {
    setStatus("Meminta izin kamera…");
    await openCamera(el.video, { width: cfg.CAMERA_WIDTH, height: cfg.CAMERA_HEIGHT });
    setStatus(`Memuat model tangan & lagu "${selectedSong.title}"…`);
    const tracker = new HandTracker();
    const notes = await loadBeatmap(selectedSong.beatmapUrl);
    await Promise.all([
      tracker.init(),
      audio.loadAssets({ bgmUrl: selectedSong.bgmUrl, notes }),
    ]);
    el.intro.hidden = true;
    document.body.classList.add("is-live");
    run({ audio, tracker, notes, initialSong: selectedSong });
  } catch (err) {
    console.error(err);
    setStatus(`Gagal: ${err.message}. Pastikan izin kamera diberikan dan halaman dibuka lewat HTTPS/localhost.`);
    el.startBtn.disabled = false;
  }
}

/**
 * Jalankan main loop setelah semua modul siap.
 * @param {{audio: AudioEngine, tracker: HandTracker, notes: import("./filter/tileEngine.js").Note[], initialSong: typeof CONFIG.SONGS[number]}} deps
 */
function run({ audio, tracker, notes, initialSong }) {
  const { video, canvas } = el;
  // Batasi resolusi kanvas maksimal 720p agar render + captureStream tetap stabil 60 FPS.
  const rawW = video.videoWidth || cfg.CAMERA_WIDTH;
  const rawH = video.videoHeight || cfg.CAMERA_HEIGHT;
  const scale = Math.min(1, cfg.CAMERA_WIDTH / rawW, cfg.CAMERA_HEIGHT / rawH);
  canvas.width = Math.round(rawW * scale);
  canvas.height = Math.round(rawH * scale);
  const aspect = canvas.width / canvas.height;

  const frameClock = new FrameClock(video);
  const pinch = new PinchDetector({ pressThresholds: cfg.PINCH_PRESS, releaseGap: cfg.PINCH_RELEASE_GAP, aspect });
  const palmDetector = new PalmGestureDetector({ holdSec: cfg.PALM_HOLD_SEC, aspect });
  const beatAnalyzer = new BeatAnalyzer(audio.analyser, {
    lowHz: cfg.BEAT_LOW_HZ,
    highHz: cfg.BEAT_HIGH_HZ,
    emaAlpha: cfg.BEAT_EMA_ALPHA,
  });
  const engine = new TileEngine(notes, cfg);
  const effects = new EffectSystem();
  const renderer = new OverlayRenderer(canvas, cfg, effects);
  const stage = new Stage(canvas, cfg);
  const recorder = new Recorder(canvas, audio.recordStream, cfg.RECORD_FPS);
  const perf = new PerfMonitor();

  let landmarks = null;
  let pinchRes = { pressed: [false, false, false, false], events: [], distances: null };
  let palm = { open: false, progress: 0, triggered: false };
  let debug = false;
  let lastNow = performance.now();
  let spacePressed = false;
  let echoOn = false;
  let currentSong = initialSong;
  let loadingSong = false;
  let detectMsAvg = 0;
  let lastDetectAt = -Infinity;
  let holdSparkAcc = 0;
  let prevState = engine.state;
  let isNewBest = false;
  /** @type {{dtMs:number, atMs:number} | null} */
  let lastTiming = null;

  /** Sinkronkan visibilitas dan label tombol toolbar sesuai state permainan. */
  const syncButtons = () => {
    const st = engine.state;
    const canPlay = st === STATE.START || st === STATE.RESULT;
    const activePlay = st === STATE.PLAYING || st === STATE.COUNTDOWN || st === STATE.PAUSED;
    el.playActionBtn.hidden = !canPlay || loadingSong;
    el.playActionBtn.textContent = st === STATE.RESULT ? "↻ Main Lagi" : "▶ Mulai";
    el.pauseBtn.hidden = !activePlay || loadingSong;
    el.pauseBtn.textContent = st === STATE.PAUSED ? "▶ Lanjut" : "⏸ Jeda";
    el.restartBtn.hidden = st === STATE.START;
    el.menuBtn.hidden = st === STATE.START;
  };

  /** Mulai permainan dari awal: dipakai untuk "mulai", "mulai ulang", dan "main lagi". */
  const startGame = () => {
    if (loadingSong) return;
    engine.start();
    effects.clear();
    stage.clear();
    beatAnalyzer.reset();
    perf.resetSamples();
    isNewBest = false;
    lastTiming = null;
    holdSparkAcc = 0;
    echoOn = false;
    audio.startSong(cfg.COUNTDOWN_SEC); // sekaligus menghentikan lagu sebelumnya bila masih berjalan
    syncButtons();
  };

  /** Hentikan permainan dan kembali ke layar awal. */
  const backToMenu = () => {
    audio.stopSong();
    engine.reset();
    engine.toStartScreen();
    effects.clear();
    stage.clear();
    beatAnalyzer.reset();
    isNewBest = false;
    lastTiming = null;
    echoOn = false;
    syncButtons();
  };

  /** Jeda permainan & audio saat ini. */
  const pauseGame = () => {
    if (engine.pause()) {
      audio.pauseSong();
      echoOn = false;
      syncButtons();
    }
  };

  /** Lanjutkan permainan dari kondisi jeda. */
  const resumeGame = () => {
    if (engine.resume()) {
      audio.resumeSong();
      syncButtons();
    }
  };

  /** Toggle jeda / lanjut saat permainan berlangsung. */
  const togglePause = () => {
    if (engine.state === STATE.PAUSED) resumeGame();
    else if (engine.state === STATE.PLAYING || engine.state === STATE.COUNTDOWN) pauseGame();
  };

  /** Ganti lagu aktif tanpa memuat ulang halaman. */
  const switchSong = async (songId) => {
    const nextSong = cfg.SONGS.find((s) => s.id === songId);
    if (!nextSong || nextSong.id === currentSong.id || loadingSong) return;
    loadingSong = true;
    el.songSelect.disabled = true;
    audio.stopSong();
    echoOn = false;
    effects.clear();
    stage.clear();
    beatAnalyzer.reset();
    isNewBest = false;
    lastTiming = null;
    engine.toStartScreen();
    syncButtons();
    try {
      const nextNotes = await loadBeatmap(nextSong.beatmapUrl);
      await audio.loadAssets({ bgmUrl: nextSong.bgmUrl, notes: nextNotes });
      audio.setEchoDelay(nextSong.echoDelaySec ?? cfg.FEVER_ECHO_DELAY);
      audio.setBgmGain(nextSong.gain ?? 1);
      engine.setNotes(nextNotes);
      currentSong = nextSong;
      selectedSong = nextSong;
      syncSongUi();
    } catch (err) {
      console.error("Gagal mengganti lagu:", err);
      el.songSelect.value = currentSong.id;
    } finally {
      loadingSong = false;
      el.songSelect.disabled = false;
      el.songSelect.blur();
      syncButtons();
    }
  };

  /**
   * Aksi gestur telapak terbuka tergantung state: mulai / Fever / main lagi.
   * @param {number} songTime
   */
  const onPalm = (songTime) => {
    if (engine.state === STATE.START || engine.state === STATE.RESULT) {
      startGame();
    } else if (engine.activateFever(songTime)) {
      effects.popup(canvas.width / 2, canvas.height * 0.4, "FEVER! SHIELD ON!", "#ffd43b");
      effects.beatRing();
      stage.flashFever(1);
      for (let i = 0; i < 4; i++) effects.flash(i, "#ffffff", 1);
    }
  };

  /**
   * Terjemahkan hasil pinch menjadi efek visual.
   * @param {number} lane
   * @param {number} songTime
   */
  const onPinch = (lane, songTime) => {
    const pad = renderer.padPosition(lane);
    const res = engine.handlePress(lane, songTime);
    if (res?.type !== "hit") {
      // Jepitan tanpa not (atau di layar awal): umpan balik kecil saja.
      effects.flash(lane, cfg.LANE_COLORS[lane], 0.5);
      return;
    }
    lastTiming = { dtMs: Math.round((res.dt ?? 0) * 1000), atMs: performance.now() };
    const fever = engine.isFever(songTime);
    // Pinch Spark: partikel di bantalan hit dan di ujung jari yang menjepit.
    const sparkColor = fever ? `hsl(${Math.random() * 360} 95% 65%)` : cfg.LANE_COLORS[lane];
    effects.burst(pad.x, pad.y, sparkColor, fever ? 48 : 28);
    const tip = landmarks?.[LANE_FINGER_TIPS[lane]];
    if (tip) effects.burst(tip.x * canvas.width, tip.y * canvas.height, cfg.THUMB_COLOR, 14);
    effects.popup(pad.x, pad.y - 80, res.judgement, res.judgement === "PERFECT" ? "#ffd43b" : "#74c0fc");
    effects.flash(lane, cfg.LANE_COLORS[lane], 1);
    // Lapisan panggung: lampu sorot, simfoni partikel, dan tingkat combo.
    stage.onHit(lane, engine.combo, fever, pad);

    // Combo ke-10 tanpa miss: maskot muncul, beri popup dan kilatan di semua jalur.
    if (engine.combo === cfg.MASCOT_COMBO_THRESHOLD) {
      effects.popup(canvas.width / 2, canvas.height * 0.36, `${cfg.MASCOT_COMBO_THRESHOLD}× COMBO! PARTY!`, "#ffd43b");
      effects.burst(canvas.width * 0.11, canvas.height * 0.42, "#ffd43b", 28);
      effects.burst(canvas.width * 0.89, canvas.height * 0.42, "#ff4d6d", 28);
      for (let i = 0; i < 4; i++) effects.flash(i, cfg.LANE_COLORS[i], 0.85);
    }
  };

  /**
   * Efek untuk event dari TileEngine (miss otomatis / hold selesai / lepas lebih awal).
   * @param {import("./filter/tileEngine.js").GameEvent} ev
   */
  const onEngineEvent = (ev) => {
    const pad = renderer.padPosition(ev.lane);
    if (ev.type === "miss") {
      effects.miss();
      effects.flash(ev.lane, "#ff0000", 0.8);
      effects.popup(pad.x, pad.y - 80, "MISS", "#ff6b6b");
    } else if (ev.type === "holdComplete") {
      effects.burst(pad.x, pad.y, cfg.LANE_COLORS[ev.lane], 24);
      effects.flash(ev.lane, cfg.LANE_COLORS[ev.lane], 0.9);
      effects.popup(pad.x, pad.y - 80, `+${ev.bonus}`, "#ffd43b");
    } else if (ev.type === "holdRelease") {
      effects.flash(ev.lane, "#ffa94d", 0.55);
      effects.popup(pad.x, pad.y - 80, "LEPAS!", "#ffa94d");
    } else if (ev.type === "shockwave") {
      effects.burst(pad.x, pad.y, "#ffd43b", 32);
      effects.flash(ev.lane, "#ffd43b", 0.95);
      effects.popup(pad.x, pad.y - 80, "SHIELD!", "#ffd43b");
      stage.onHit(ev.lane, engine.combo, true, pad);
      if (engine.combo === cfg.MASCOT_COMBO_THRESHOLD) {
        effects.popup(canvas.width / 2, canvas.height * 0.36, `${cfg.MASCOT_COMBO_THRESHOLD}× COMBO! PARTY!`, "#ffd43b");
        effects.burst(canvas.width * 0.11, canvas.height * 0.42, "#ffd43b", 28);
        effects.burst(canvas.width * 0.89, canvas.height * 0.42, "#ff4d6d", 28);
      }
    }
  };

  window.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    const interactive = tag === "SELECT" || tag === "BUTTON" || tag === "INPUT" || tag === "TEXTAREA" || tag === "A";
    if (e.code === "Space") {
      if (tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA") return;
      e.preventDefault();
      if (engine.state !== STATE.PAUSED) spacePressed = true;
    } else if (e.key === "Enter") {
      if (interactive) return;
      startGame();
    } else if (e.key === "p" || e.key === "P") {
      togglePause();
    } else if (e.key === "Escape") {
      backToMenu();
    } else if (e.key === "d" || e.key === "D") {
      debug = !debug;
    } else if (e.key === "[") {
      cfg.INPUT_OFFSET = Math.max(-0.3, cfg.INPUT_OFFSET - 0.01);
      writeStorage(LS_OFFSET_KEY, +cfg.INPUT_OFFSET.toFixed(3));
      effects.popup(canvas.width / 2, canvas.height * 0.28, `Offset ${(cfg.INPUT_OFFSET * 1000).toFixed(0)} ms`, "#74c0fc");
    } else if (e.key === "]") {
      cfg.INPUT_OFFSET = Math.min(0.5, cfg.INPUT_OFFSET + 0.01);
      writeStorage(LS_OFFSET_KEY, +cfg.INPUT_OFFSET.toFixed(3));
      effects.popup(canvas.width / 2, canvas.height * 0.28, `Offset ${(cfg.INPUT_OFFSET * 1000).toFixed(0)} ms`, "#74c0fc");
    } else if (e.key === "r" || e.key === "R") {
      el.recBtn.click();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && (engine.state === STATE.PLAYING || engine.state === STATE.COUNTDOWN)) {
      pauseGame();
    }
  });

  el.songSelect.addEventListener("change", () => switchSong(el.songSelect.value));
  el.playActionBtn.addEventListener("click", () => {
    el.playActionBtn.blur();
    startGame();
  });
  el.pauseBtn.addEventListener("click", () => {
    el.pauseBtn.blur();
    togglePause();
  });
  el.restartBtn.addEventListener("click", () => {
    el.restartBtn.blur();
    startGame();
  });
  el.menuBtn.addEventListener("click", () => {
    el.menuBtn.blur();
    backToMenu();
  });
  if (el.volSlider) {
    el.volSlider.addEventListener("input", () => {
      savedVolume = Number(el.volSlider.value) / 100;
      audio.setMasterVolume(savedVolume);
      writeStorage(LS_VOLUME_KEY, +savedVolume.toFixed(2));
    });
  }
  el.recBtn.addEventListener("click", async () => {
    el.recBtn.blur();
    try {
      if (!recorder.isRecording) {
        recorder.start();
        el.recBtn.textContent = "⏹ Stop & Unduh";
        el.recBtn.classList.add("recording");
      } else {
        Recorder.download(await recorder.stop());
        el.recBtn.textContent = "⏺ Rekam";
        el.recBtn.classList.remove("recording");
      }
    } catch (err) {
      console.error("Gagal merekam video:", err);
      el.recBtn.textContent = "⏺ Rekam";
      el.recBtn.classList.remove("recording");
      effects.popup(canvas.width / 2, canvas.height * 0.28, "Rekaman tidak didukung browser", "#ff6b6b");
    }
  });
  el.songSelect.hidden = false;
  el.recBtn.hidden = false;
  if (el.volWrap) el.volWrap.hidden = false;
  syncSongUi();
  syncButtons();

  /** Main loop, dipanggil tiap refresh layar. */
  const loop = (now) => {
    perf.tick(now);
    const dt = Math.min(0.1, (now - lastNow) / 1000);
    lastNow = now;

    // 1) Tracking: hanya jika ada frame kamera baru dan tidak mencekik loop 60 FPS.
    let frameT0 = null;
    const minDetectInterval = detectMsAvg < 13 ? 0 : Math.min(28, detectMsAvg * 1.6);
    if (now - lastDetectAt >= minDetectInterval && frameClock.hasNewFrame()) {
      frameT0 = Math.min(frameClock.lastCaptureTime ?? now, now);
      lastDetectAt = now;
      const d0 = performance.now();
      landmarks = tracker.detect(video, now);
      const dCost = performance.now() - d0;
      detectMsAvg = detectMsAvg ? 0.85 * detectMsAvg + 0.15 * dCost : dCost;
      pinchRes = pinch.update(landmarks, tracker.worldLandmarks);
      palm = palmDetector.update(landmarks, pinchRes.distances, now / 1000, tracker.worldLandmarks);
    } else {
      // Event hanya berlaku di frame deteksinya.
      pinchRes = { ...pinchRes, events: [] };
      palm = { ...palm, triggered: false };
    }

    // 2) Jam lagu (sumber kebenaran waktu); bernilai 0 saat lagu tidak diputar.
    const songTime = audio.getSongTime() - cfg.AUDIO_OFFSET;
    const paused = engine.state === STATE.PAUSED;

    if (!paused) {
      // 3) Input gestur.
      if (palm.triggered || spacePressed) onPalm(songTime);
      spacePressed = false;
      for (const lane of pinchRes.events) onPinch(lane, songTime);

      // 4) Logika permainan: hold note + perisai Fever Shockwave + auto-miss.
      for (const ev of engine.update(songTime, audio.duration, pinchRes.pressed, palm.open)) onEngineEvent(ev);

      // Percikan partikel kontinu selama hold note ditahan.
      if (engine.state === STATE.PLAYING) {
        holdSparkAcc += dt;
        if (holdSparkAcc >= 0.045) {
          holdSparkAcc = 0;
          for (const n of engine.visibleNotes(songTime)) {
            if (n.status === "HOLDING") {
              const pad = renderer.padPosition(n.lane);
              effects.burst(pad.x, pad.y, cfg.LANE_COLORS[n.lane], 3);
            }
          }
        }
      }
    } else {
      spacePressed = false;
    }

    if (engine.state !== prevState) {
      if (engine.state === STATE.RESULT) {
        const prevBest = highScores[currentSong.id]?.score ?? 0;
        if (engine.score > 0 && engine.score > prevBest) {
          isNewBest = true;
          highScores[currentSong.id] = {
            score: engine.score,
            accuracy: +engine.accuracy.toFixed(1),
            grade: engine.grade,
          };
          writeStorage(LS_SCORES_KEY, highScores);
          refreshSongCardBadges();
        }
      }
      prevState = engine.state;
      syncButtons();
    }

    // 5) Efek audio-reaktif dan Fever (echo hanya diubah saat statusnya berganti).
    const beat = paused ? { energy: 0, isBeat: false } : beatAnalyzer.update(now);
    if (!paused && beat.isBeat) effects.beatRing();
    const fever = engine.state === STATE.PLAYING && engine.isFever(songTime);
    if (fever !== echoOn) {
      audio.setEcho(fever);
      echoOn = fever;
    }
    if (!paused) effects.update(dt);

    // 6) Render.
    const zoom = engine.state === STATE.PLAYING ? stage.cameraZoom(beat.energy) : 1;
    renderer.render({
      video, landmarks, pinch: pinchRes, palm, engine, songTime, beat, fever, perf,
      recording: recorder.isRecording, debug, inputOffset: cfg.INPUT_OFFSET,
      usingFallbackBgm: audio.usingFallbackBgm, song: currentSong, loadingSong,
      zoom,
      songDuration: audio.duration,
      bestScore: highScores[currentSong.id] ?? null,
      isNewBest,
      lastTiming,
    });

    // 6b) Lapisan panggung (lampu sorot, partikel, maskot) digambar setelah
    // renderer utama, hanya selama permainan berjalan.
    if (!paused) stage.update(dt, beat, fever);
    if (engine.state === STATE.PLAYING || engine.state === STATE.COUNTDOWN) {
      stage.draw(now / 1000, beat, fever);
    }

    // 7) Latensi: dari frame kamera ditangkap sampai hasilnya selesai digambar.
    if (frameT0 !== null) perf.addLatency(performance.now() - frameT0, pinchRes.events.length > 0);

    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

initSongSelector();
el.startBtn.addEventListener("click", boot);
