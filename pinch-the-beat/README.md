# Pinch The Beat

Game ritme berbasis penglihatan komputer (*hand-tracking* pinch 4 jari) menggunakan MediaPipe Hand Landmarker, OpenCV, dan `sounddevice`.

## Struktur Proyek

```text
pinch-the-beat/
├── .gitignore
├── README.md
├── requirements.txt
├── main.py                        # Entry point: inisialisasi, audio thread, & main loop (~30 FPS)
├── assets/
│   ├── audio/
│   │   ├── bgm.wav                # River Flows In You (potongan 60–75 dtk + jeda 2–3 dtk, 44100 Hz)
│   │   ├── sfx_hit.wav            # Efek suara saat tuts kena (44100 Hz)
│   │   └── sfx_miss.wav           # Efek suara saat tuts meleset (44100 Hz)
│   ├── beatmaps/
│   │   ├── song1.json             # Beatmap final 4 jalur (hasil Tap-to-Record)
│   │   └── song1_dummy.json       # Beatmap tiruan (5–8 nada) untuk uji blok piano awal
│   └── models/
│       └── hand_landmarker.task   # Model resmi MediaPipe Hand Landmarker
├── src/
│   ├── __init__.py
│   ├── tracking/                  # PIC: Anggota 1 (branch: feat/hand-tracking)
│   │   ├── __init__.py
│   │   ├── hand_tracker.py        # Akuisisi kamera, flip horizontal, & 21 landmark MediaPipe
│   │   └── pinch_detector.py      # Normalisasi jarak (palm_size), hysteresis 4 jari, & closest-finger lock
│   ├── filter/                    # PIC: Anggota 2 (branch: feat/filter-ui)
│   │   ├── __init__.py
│   │   ├── tile_engine.py         # Hitung posisi Y tuts dari PCM time, hit-window, skor, & state UI
│   │   └── overlay_renderer.py    # 6 layer overlay OpenCV, efek spark/miss, & HUD
│   └── audio/                     # PIC: Anggota 3 (branch: feat/audio-beatmap)
│       ├── __init__.py
│       ├── audio_engine.py        # Stream sounddevice, PCM clock (current_time), & SFX mixer
│       └── beat_analyzer.py       # FFT band piano (130–400 Hz) + RMS + EMA smoothing (beat_energy)
└── tools/
    └── tap_to_record.py           # Skrip bantu rekam ketukan 1–4 ke song1.json sambil memutar bgm.wav
```

## Pembagian Modul & Branch

| Modul | Folder | PIC | Branch |
| --- | --- | --- | --- |
| Hand Tracking & Pinch | `src/tracking/` | Anggota 1 | `feat/hand-tracking` |
| Filter, Tile Engine & UI | `src/filter/` | Anggota 2 | `feat/filter-ui` |
| Audio Engine & Beat Analyzer | `src/audio/` | Anggota 3 | `feat/audio-beatmap` |

## Setup Awal

1. Instal dependensi:
   ```bash
   pip install -r requirements.txt
   ```
2. Siapkan aset berikut sebelum menjalankan game:
   - `assets/models/hand_landmarker.task`
   - `assets/audio/bgm.wav`, `sfx_hit.wav`, `sfx_miss.wav`
   - `assets/beatmaps/song1.json` (atau `song1_dummy.json` untuk uji awal)
3. Jalankan perekam beatmap (opsional):
   ```bash
   python tools/tap_to_record.py
   ```
4. Jalankan aplikasi utama:
   ```bash
   python main.py
   ```
