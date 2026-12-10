/**
 * @file Konfigurasi global Pinch the Beat.
 * Semua angka yang perlu dikalibrasi (threshold pinch, hit-window, offset) dikumpulkan di sini
 * supaya tiap modul tidak menyimpan "magic number" sendiri.
 */

/** Versi MediaPipe Tasks Vision yang dipakai (CDN jsDelivr). */
const MEDIAPIPE_VERSION = "0.10.14";

export const CONFIG = Object.freeze({
  // ---------- Aset ----------
  /** Modul JS MediaPipe Tasks Vision (ES module). */
  MEDIAPIPE_BUNDLE_URL: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/vision_bundle.mjs`,
  /** Folder file WASM MediaPipe. */
  MEDIAPIPE_WASM_URL: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`,
  /** Model resmi Hand Landmarker (float16). */
  HAND_MODEL_URL:
    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
  BGM_URL: "assets/audio/River In You.wav",
  BEATMAP_URL: "assets/beatmaps/song1.json",
  BEATMAP_FALLBACK_URL: "assets/beatmaps/song1.json",
  MASCOT_URL: "assets/images/mascot.png",
  MASCOT_BACK_URL: "assets/images/mascot_back.png",

  /** Daftar lagu yang bisa dipilih pemain. Tambahkan entri baru di sini untuk menambah lagu. */
  SONGS: [
    {
      id: "river-in-you",
      title: "River Flows in You",
      subtitle: "79.5 BPM · ~73 dtk",
      bpm: 79.5,
      bgmUrl: "assets/audio/River In You.wav",
      beatmapUrl: "assets/beatmaps/song1.json",
      echoDelaySec: 0.377,
    },
    {
      id: "hindia",
      title: "Hindia",
      subtitle: "105 BPM · 73 dtk",
      bpm: 105,
      bgmUrl: "assets/audio/Hindia.wav",
      beatmapUrl: "assets/beatmaps/song2.json",
      echoDelaySec: 0.286,
    },
    {
      id: "safe-and-sound",
      title: "Safe and Sound",
      subtitle: "118 BPM · 73 dtk",
      bpm: 118,
      bgmUrl: "assets/audio/Safe and Sound.wav",
      beatmapUrl: "assets/beatmaps/song3.json",
      echoDelaySec: 0.254,
    },
    {
      id: "shut-up-and-dance",
      title: "Shut Up and Dance",
      subtitle: "128 BPM · 82 dtk",
      bpm: 128,
      bgmUrl: "assets/audio/Shut Up and Dance.wav",
      beatmapUrl: "assets/beatmaps/song4.json",
      echoDelaySec: 0.234,
    },
    {
      id: "yamko-rambe-yamko",
      title: "Yamko Rambe Yamko",
      subtitle: "124 BPM · 85 dtk",
      bpm: 124,
      bgmUrl: "assets/audio/Yamko Rambe Yamko.wav",
      beatmapUrl: "assets/beatmaps/song5.json",
      echoDelaySec: 0.242,
    },
    {
      id: "inshallah",
      title: "inshallah",
      subtitle: "bbno$ · 126 BPM · 76 dtk",
      bpm: 126,
      bgmUrl: "assets/audio/Inshallah.wav",
      beatmapUrl: "assets/beatmaps/song6.json",
      echoDelaySec: 0.238,
    },
    {
      id: "the-fox",
      title: "what does the fox say",
      subtitle: "Ylvis · 128 BPM · 75 dtk",
      bpm: 128,
      bgmUrl: "assets/audio/What Does the Fox Say.wav",
      beatmapUrl: "assets/beatmaps/song7.json",
      echoDelaySec: 0.234,
    },
    {
      id: "laskar-pelangi",
      title: "Laskar Pelangi",
      subtitle: "Nidji · 90 BPM · 225 dtk",
      bpm: 90,
      bgmUrl: "assets/audio/Laskar Pelangi.mp3",
      beatmapUrl: "assets/beatmaps/song8.json",
      echoDelaySec: 0.333,
      gain: 1.75,
    },
  ],

  // ---------- Kamera ----------
  CAMERA_WIDTH: 1280,
  CAMERA_HEIGHT: 720,

  // ---------- Tracking (Anggota 1) ----------
  /** Ambang "tekan" d_norm 3D (distal pad ke ibu jari) per jari [telunjuk, tengah, manis, kelingking]. */
  PINCH_PRESS: [0.28, 0.3, 0.32, 0.34],
  /** Ambang "lepas" maksimum = PINCH_PRESS + gap (hysteresis adaptif). */
  PINCH_RELEASE_GAP: 0.08,
  /** Lama telapak terbuka harus ditahan (detik) agar gestur "palm" terpicu (cepat agar tidak memutus streak). */
  PALM_HOLD_SEC: 0.2,

  // ---------- Gameplay (Anggota 2) ----------
  HIT_WINDOW_PERFECT: 0.12,
  HIT_WINDOW_GOOD: 0.22,
  /** Berapa detik ke depan tuts sudah terlihat jatuh dari atas layar. */
  LOOKAHEAD_SEC: 1.8,
  /** Posisi garis hit (proporsi tinggi canvas). */
  HIT_LINE_Y: 0.82,
  COUNTDOWN_SEC: 3,
  SCORE_PERFECT: 300,
  SCORE_GOOD: 100,
  FEVER_GAIN_PER_HIT: 0.08,
  FEVER_DURATION_SEC: 8,
  FEVER_MULTIPLIER: 2,
  /** Lama perisai gelombang kejut (detik) setelah Fever aktif yang otomatis menyapu tuts menjadi PERFECT agar streak aman. */
  FEVER_SHIELD_SEC: 0.75,
  /** Jumlah combo berturut-turut tanpa miss untuk membuka efek spesial Maskot + warna semangat (Hype). */
  MASCOT_COMBO_THRESHOLD: 10,

  // ---------- Sinkronisasi (dikalibrasi saat integrasi) ----------
  /** Geser jam lagu (detik). Positif = tuts dianggap lebih lambat. */
  AUDIO_OFFSET: 0,
  /** Kompensasi latensi kamera + deteksi (detik). Waktu pinch dimundurkan sebesar ini. */
  INPUT_OFFSET: 0.08,

  // ---------- Audio (Anggota 3) ----------
  BEAT_LOW_HZ: 130,
  BEAT_HIGH_HZ: 400,
  BEAT_EMA_ALPHA: 0.25,
  /** Jeda echo saat Fever (detik). 0.377 = setengah ketukan lagu (79.5 BPM). */
  FEVER_ECHO_DELAY: 0.377,

  // ---------- Tampilan ----------
  LANE_COLORS: ["#ff4d6d", "#4dabf7", "#51cf66", "#b197fc"],
  LANE_NAMES: ["Telunjuk", "Tengah", "Manis", "Kelingking"],
  THUMB_COLOR: "#ffd43b",
  RECORD_FPS: 30,
});
