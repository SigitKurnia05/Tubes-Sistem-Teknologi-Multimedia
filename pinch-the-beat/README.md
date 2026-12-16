# Pinch the Beat — source app

Folder ini adalah isi web app yang di-deploy ke GitHub Pages. Dokumentasi lengkap (fitur, lagu, tim, lisensi) ada di [README utama](../README.md).

## Menjalankan

```bash
npm start                    # http-server di http://localhost:8080
# atau: python -m http.server 8080
```

## Peta modul

| Berkas | Isi |
| --- | --- |
| `index.html`, `css/style.css`, `js/parallax.js` | Beranda: parallax, panduan 5 jari, kartu lagu (`play.html?song=<id>`) |
| `play.html`, `css/play.css`, `js/main.js` | Arena: inisialisasi modul dan main loop per frame |
| `js/config.js` | Semua konstanta (ambang *pinch*, hit-window, offset, Fever) dan katalog `SONGS` |
| `js/tracking/camera.js` | Buka webcam (tanpa mikrofon), catat waktu tangkap frame (`FrameClock`) |
| `js/tracking/handTracker.js` | MediaPipe Hand Landmarker (GPU, fallback CPU), koordinat dicerminkan |
| `js/tracking/geometry.js` | Indeks landmark, jarak *pad-to-pad*, ukuran telapak, *curl* jari |
| `js/tracking/pinchDetector.js` | Deteksi jepit 4 jari: skor, *closest-finger lock*, *hysteresis* adaptif |
| `js/tracking/gestureDetector.js` | Telapak terbuka ditahan 0,2 dtk |
| `js/filter/tileEngine.js` | State permainan, penilaian, *hold note*, combo, *grade*, Fever + Shield |
| `js/filter/overlayRenderer.js` | Render kanvas: kamera, Beat Pulse, jalur, tuts, kerangka tangan, HUD |
| `js/filter/effects.js` | Partikel, popup, flash jalur, cincin beat, guncangan miss |
| `js/filter/stage.js` | Lampu sorot, partikel combo, 5 kepala hewan, *zoom* kamera |
| `js/filter/mascot.js` | Maskot kucing 360° (`mascot.png` / `mascot_back.png`) |
| `js/audio/audioEngine.js` | BGM, jam lagu, volume, jeda, *echo* Fever, aliran audio untuk rekaman |
| `js/audio/beatAnalyzer.js` | Energi 130–400 Hz + RMS + EMA dan deteksi ketukan |
| `js/audio/synth.js` | Musik sintetis cadangan jika berkas `.wav` gagal dimuat |
| `js/recorder/recorder.js` | MediaRecorder: kanvas + audio → `.webm`/`.mp4` |
| `js/utils/perfMonitor.js` | FPS (rata-rata, p5) dan latensi (rata-rata, p95) |
| `tools/tap-to-record.html`, `tools/tapToRecord.js` | Alat membuat beatmap: tekan `1`–`4` atau `D F J K` sambil lagu diputar (tahan ≥ 0,22 dtk = *hold note*) |

Format beatmap (`assets/beatmaps/songN.json`): `{ "title": "...", "notes": [{ "time": 1.23, "lane": 1, "duration": 0.5 }] }`. `time` dalam detik, `lane` bernilai 1–4 (telunjuk sampai kelingking), dan `duration` hanya ada pada *hold note*.
