/**
 * @file Entry point: inisialisasi semua modul dan main loop.
 *
 * Pipeline per frame:
 *   kamera -> MediaPipe 21 landmark -> PinchDetector (d_norm + hysteresis + lock)
 *          -> PalmGestureDetector (open palm)
 *   AudioEngine.getSongTime() -> TileEngine (hit-window, skor, auto-miss, Fever)
 *   AnalyserNode -> BeatAnalyzer (energi + onset)
 *   -> EffectSystem + OverlayRenderer (canvas) -> Recorder (canvas + audio)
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
import { Recorder } from "./recorder/recorder.js";
import { PerfMonitor } from "./utils/perfMonitor.js";

/** Salinan konfigurasi yang boleh diubah saat runtime (kalibrasi INPUT_OFFSET). */
const cfg = { ...CONFIG };

const el = {
  video: /** @type {HTMLVideoElement} */ (document.getElementById("cam")),
  canvas: /** @type {HTMLCanvasElement} */ (document.getElementById("stage")),
  startBtn: document.getElementById("startBtn"),
  recBtn: document.getElementById("recBtn"),
  intro: document.getElementById("intro"),
  status: document.getElementById("status"),
};

/**
 * Muat beatmap final; jika belum ada, pakai beatmap dummy.
 * @returns {Promise<import("./filter/tileEngine.js").Note[]>}
 */
async function loadBeatmap() {
  for (const url of [cfg.BEATMAP_URL, cfg.BEATMAP_FALLBACK_URL]) {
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
  const audio = new AudioEngine();
  audio.createContext(); // harus sinkron di dalam handler klik

  try {
    setStatus("Meminta izin kamera…");
    await openCamera(el.video, { width: cfg.CAMERA_WIDTH, height: cfg.CAMERA_HEIGHT });
    setStatus("Memuat model tangan & audio…");
    const tracker = new HandTracker();
    const notes = await loadBeatmap();
    await Promise.all([
      tracker.init(),
      audio.loadAssets({ bgmUrl: cfg.BGM_URL, notes }),
    ]);
    el.intro.hidden = true;
    el.recBtn.hidden = false;
    run({ audio, tracker, notes });
  } catch (err) {
    console.error(err);
    setStatus(`Gagal: ${err.message}. Pastikan izin kamera diberikan dan halaman dibuka lewat HTTPS/localhost.`);
    el.startBtn.disabled = false;
  }
}

/**
 * Jalankan main loop setelah semua modul siap.
 * @param {{audio: AudioEngine, tracker: HandTracker, notes: any[]}} deps
 */
function run({ audio, tracker, notes }) {
  const { video, canvas } = el;
  canvas.width = video.videoWidth || cfg.CAMERA_WIDTH;
  canvas.height = video.videoHeight || cfg.CAMERA_HEIGHT;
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
  const recorder = new Recorder(canvas, audio.recordStream, cfg.RECORD_FPS);
  const perf = new PerfMonitor();

  let landmarks = null;
  let pinchRes = { pressed: [false, false, false, false], events: [], distances: null };
  let palm = { open: false, progress: 0, triggered: false };
  let debug = false;
  let lastNow = performance.now();
  let manualTrigger = false;

  /** Mulai permainan baru: hitung mundur lalu lagu diputar. */
  const startGame = () => {
    engine.start();
    perf.resetSamples();
    audio.startSong(cfg.COUNTDOWN_SEC);
  };

  /**
   * Aksi gestur telapak terbuka tergantung state: mulai / Fever / main lagi.
   * @param {number} songTime
   */
  const onPalm = (songTime) => {
    if (engine.state === STATE.START) startGame();
    else if (engine.state === STATE.RESULT) engine.toStartScreen();
    else if (engine.activateFever(songTime)) {
      effects.popup(canvas.width / 2, canvas.height * 0.4, "FEVER!", "#ffd43b");
      for (let i = 0; i < 4; i++) effects.flash(i, "#ffffff", 1);
    }
  };

  /**
   * Terjemahkan hasil pinch menjadi efek visual.
   * @param {number} lane
   * @param {number} songTime
   */
  const onPinch = (lane, songTime) => {
    const { x, w } = renderer.laneRect(lane);
    const cx = x + w / 2;
    const tip = landmarks?.[LANE_FINGER_TIPS[lane]];
    const res = engine.handlePress(lane, songTime);
    const fever = engine.isFever(songTime);
    if (res?.type === "hit") {
      const color = res.judgement === "PERFECT" ? "#ffd43b" : "#74c0fc";
      // EFEK GESTUR "Pinch Spark": ledakan di ujung jari dan di kotak jalur.
      effects.burst(cx, renderer.hitY, fever ? `hsl(${Math.random() * 360} 95% 65%)` : cfg.LANE_COLORS[lane], fever ? 48 : 28);
      if (tip) effects.burst(tip.x * canvas.width, tip.y * canvas.height, cfg.THUMB_COLOR, 14);
      effects.popup(cx, renderer.hitY - 70, res.judgement, color);
      effects.flash(lane, cfg.LANE_COLORS[lane], 1);
    } else {
      // Jepitan tanpa not (atau di layar awal): umpan balik kecil saja.
      effects.flash(lane, cfg.LANE_COLORS[lane], 0.5);
    }
  };

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      manualTrigger = true;
    } else if (e.key === "d" || e.key === "D") debug = !debug;
    else if (e.key === "[") cfg.INPUT_OFFSET = Math.max(-0.3, cfg.INPUT_OFFSET - 0.01);
    else if (e.key === "]") cfg.INPUT_OFFSET = Math.min(0.5, cfg.INPUT_OFFSET + 0.01);
    else if (e.key === "r" || e.key === "R") el.recBtn.click();
  });

  el.recBtn.addEventListener("click", async () => {
    if (!recorder.isRecording) {
      recorder.start();
      el.recBtn.textContent = "⏹ Stop & Unduh";
      el.recBtn.classList.add("recording");
    } else {
      const blob = await recorder.stop();
      Recorder.download(blob);
      el.recBtn.textContent = "⏺ Rekam";
      el.recBtn.classList.remove("recording");
    }
  });

  /** Main loop, dipanggil tiap refresh layar. */
  const loop = (now) => {
    perf.tick(now);
    const dt = Math.min(0.1, (now - lastNow) / 1000);
    lastNow = now;

    // 1) Tracking: hanya jika ada frame kamera baru.
    let frameT0 = null;
    if (frameClock.hasNewFrame()) {
      frameT0 = frameClock.lastCaptureTime ?? now;
      if (frameT0 > now) frameT0 = now;
      landmarks = tracker.detect(video, now);
      pinchRes = pinch.update(landmarks);
      palm = palmDetector.update(landmarks, pinchRes.distances, now / 1000);
    } else {
      pinchRes = { ...pinchRes, events: [] }; // event hanya berlaku di frame deteksinya
      palm = { ...palm, triggered: false };
    }

    // 2) Jam lagu (sumber kebenaran waktu).
    const songTime = engine.state === STATE.START ? 0 : audio.getSongTime() - cfg.AUDIO_OFFSET;

    // 3) Input gestur.
    if (palm.triggered || manualTrigger) onPalm(songTime);
    manualTrigger = false;
    for (const lane of pinchRes.events) onPinch(lane, songTime);

    // 4) Logika permainan + hold note + auto-miss.
    for (const ev of engine.update(songTime, audio.duration, pinchRes.pressed)) {
      const { x, w } = renderer.laneRect(ev.lane);
      const cx = x + w / 2;
      if (ev.type === "miss") {
        effects.miss();
        effects.flash(ev.lane, "#ff0000", 0.8);
        effects.popup(cx, renderer.hitY - 70, "MISS", "#ff6b6b");
      } else if (ev.type === "holdComplete") {
        effects.burst(cx, renderer.hitY, cfg.LANE_COLORS[ev.lane], 24);
        effects.flash(ev.lane, cfg.LANE_COLORS[ev.lane], 0.9);
        effects.popup(cx, renderer.hitY - 70, `+${ev.bonus}`, "#ffd43b");
      }
    }
    if (engine.state === STATE.START) audio.stopSong();

    // 5) Efek audio-reaktif dan Fever.
    const beat = beatAnalyzer.update(now);
    if (beat.isBeat) effects.beatRing();
    const fever = engine.state === STATE.PLAYING && engine.isFever(songTime);
    audio.setEcho(fever);
    effects.update(dt);

    // 6) Render.
    renderer.render({
      video, landmarks, pinch: pinchRes, palm, engine, songTime, beat, fever, perf,
      recording: recorder.isRecording, debug, inputOffset: cfg.INPUT_OFFSET,
      usingFallbackBgm: audio.usingFallbackBgm,
    });

    // 7) Latensi: dari frame kamera ditangkap sampai hasilnya selesai digambar.
    if (frameT0 !== null) perf.addLatency(performance.now() - frameT0, pinchRes.events.length > 0);

    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

el.startBtn.addEventListener("click", boot);
