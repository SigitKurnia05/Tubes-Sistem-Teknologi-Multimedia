**🔗 App: https://sigitkurnia05.github.io/Tubes-Sistem-Teknologi-Multimedia/**  *(aktif setelah GitHub Pages dinyalakan)*

# Pinch the Beat

Filter interaktif berbentuk game ritme 4 jalur yang dimainkan tanpa sentuhan. Kamera membaca 21 titik tangan
(MediaPipe Hand Landmarker). Pemain menjepit ibu jari dengan telunjuk, tengah, manis, atau kelingking untuk
menekan jalur 1–4 tepat saat tuts menyentuh garis. Tampilan latar berdenyut mengikuti ketukan lagu. Telapak
tangan terbuka mengaktifkan Fever Mode. Permainan bisa direkam menjadi video bersuara.

> TODO: tambahkan GIF demo di sini (`docs/demo.gif`).

## Anggota & Pembagian Tugas

| Nama | NIM | GitHub | Modul |
| --- | --- | --- | --- |
| Sigit Kurnia Hartawan | 123140033 | [@SigitKurnia05](https://github.com/SigitKurnia05) | *(isi)* |
| *(isi)* | *(isi)* | [@bayybrigas04](https://github.com/bayybrigas04) | *(isi)* |
| *(isi)* | *(isi)* | *(isi)* | *(isi)* |

| Modul | Folder / file | Isi |
| --- | --- | --- |
| Tracking (Anggota 1) | `js/tracking/` | kamera, 21 landmark, normalisasi jarak, hysteresis, closest-finger lock, gestur telapak |
| Filter & UI (Anggota 2) | `js/filter/` | tile engine, hit-window & skor, state UI, Fever, efek partikel, renderer canvas, HUD |
| Audio & Rekam (Anggota 3) | `js/audio/`, `js/recorder/`, `tools/`, `assets/` | jam lagu, SFX + echo, analisis beat, perekam video, tap-to-record beatmap |
| Integrasi (bersama) | `js/main.js`, `js/config.js`, `js/utils/` | main loop, konfigurasi, pengukur FPS/latensi |

## Cara Pakai

1. Buka URL app (Chrome/Edge disarankan) dan klik **Mulai Kamera**. Izinkan akses kamera.
2. Angkat satu tangan menghadap kamera, kira-kira 40–80 cm dari layar.
3. **Tahan telapak terbuka ✋** sekitar 0,5 detik untuk mulai. Hitung mundur 3 detik.
4. Jepit ibu jari dengan jari jalur yang sesuai saat tuts sampai di garis.
5. Saat gauge Fever penuh, tahan telapak terbuka untuk mengaktifkan Fever (skor ×2).
6. Tekan **⏺ Rekam** (atau `R`) untuk merekam. Tekan lagi untuk berhenti dan mengunduh video.

Keyboard: `Spasi` = mulai/Fever, `D` = panel debug (nilai d_norm), `[` `]` = kalibrasi INPUT_OFFSET ±10 ms.

## Menjalankan Secara Lokal

Tidak ada proses build. Cukup jalankan server statis, karena kamera hanya bisa diakses dari `localhost` atau HTTPS.

```bash
cd pinch-the-beat
npm start                  # butuh Node.js, membuka http://localhost:8080
# atau tanpa Node:
python -m http.server 8080
```

Lalu buka `http://localhost:8080`. Library MediaPipe dan model tangan dimuat dari CDN, jadi perlu internet.
Jika `assets/audio/lagu.wav` atau SFX belum ada, app memakai suara sintetis. Jika `song1.json` belum ada,
app memakai `song1_dummy.json`.

Membuat beatmap: buka `http://localhost:8080/tools/tap-to-record.html`.

## Efek & Pemicunya

| # | Efek | Jenis | Pemicu |
| --- | --- | --- | --- |
| 1 | **Pinch Spark**: ledakan partikel di jalur & ujung jari, teks PERFECT/GOOD, kilat jalur, SFX hit | Visual berbasis landmark tangan | Gestur pinch (ibu jari + jari 1–4) |
| 2 | **Beat Pulse**: vignette, cincin, dan kecerahan garis jalur berdenyut mengikuti energi musik | Visual berbasis audio (FFT 130–400 Hz + RMS) | Otomatis dari ketukan lagu |
| 3 | **Fever Mode**: jalur pelangi, partikel lebih banyak, skor ×2, **echo** pada SFX | Visual + efek audio (feedback delay) | Gestur telapak terbuka saat gauge penuh |
| 4 | **Miss Shake**: layar bergetar, kilat merah, SFX miss | Visual | Tuts terlewat (auto-miss > 0,22 s) |

## Rancangan Pipeline

> ⚠️ Bagian ini **wajib ditulis ulang dengan kata-kata kelompok sendiri** (ketentuan ToR). Diagram dan poin di
> bawah hanya catatan teknis sebagai bahan.

```text
Webcam ─► <video> ─► MediaPipe Hand Landmarker (VIDEO mode, 1 tangan) ─► 21 landmark (mirror x)
                                                                       │
                       ┌───────────────────────────────────────────────┴───────────────┐
                       ▼                                                               ▼
        PinchDetector: d_norm = |tip_i − tip_4| / |lm9 − lm0|          PalmGestureDetector
        hysteresis (tekan < 0.25, lepas > 0.35)                         (4 jari lurus + tahan 0.4 s)
        closest-finger lock                                                            │
                       │ event pinch(lane)                                             │ trigger
                       ▼                                                               ▼
AudioContext.currentTime ─► songTime ─► TileEngine: hit-window (Perfect ≤ 0.12 s, Good ≤ 0.22 s),
                                         auto-miss, skor, combo, gauge Fever
BGM ─► AnalyserNode ─► BeatAnalyzer (energi pita piano + RMS + EMA, onset) ───────┐
                       │                                                          │
                       ▼                                                          ▼
               EffectSystem + OverlayRenderer (canvas 8 layer) ◄──────────────────┘
                       │
         canvas.captureStream() + MediaStreamDestination(BGM+SFX) ─► MediaRecorder ─► .webm
```

Catatan alasan desain (bahan):
- Pinch dipilih dibanding "air tap" karena kamera 2D tidak akurat membaca kedalaman (sumbu z) pada gerakan cepat.
- Jarak dibagi ukuran telapak agar ambang yang sama berlaku saat tangan dekat atau jauh dari kamera. Koordinat x dikali aspect ratio supaya jarak horizontal tidak terdistorsi.
- Hysteresis (dua ambang) mencegah satu jepitan terbaca berkali-kali akibat jitter landmark.
- Closest-finger lock: jari manis dan kelingking sering ikut menutup bersamaan, jadi hanya jari terdekat yang dihitung.
- Posisi tuts dihitung dari jam audio, bukan dari jumlah frame, supaya tetap sinkron dengan musik saat FPS turun. `INPUT_OFFSET` mengompensasi latensi kamera dan deteksi.
- Semua proses di browser (bukan server) supaya latensi rendah dan video pengguna tidak dikirim ke mana pun.

## Performa (FPS & Latensi)

Diukur otomatis oleh app (lihat layar hasil setelah lagu selesai). Latensi = waktu dari frame kamera ditangkap
sampai efeknya selesai digambar di canvas.

| Perangkat (CPU/GPU, browser) | Resolusi | FPS rata-rata | FPS min (p5) | Latensi rata-rata | Latensi p95 | Latensi pinch |
| --- | --- | --- | --- | --- | --- | --- |
| *(isi)* | 1280×720 | | | | | |
| *(isi)* | 1280×720 | | | | | |

## Logbook Mingguan

| Minggu | Tanggal | Anggota | Kegiatan |
| --- | --- | --- | --- |
| 1 | 19–26 Nov 2026 | Semua | Diskusi ide, pengajuan judul "Pinch the Beat" (disetujui). *(lengkapi)* |
| 1 | 20 Nov 2026 | Sigit | Membuat repositori. *(lengkapi)* |
| 2 | 27 Nov – 3 Des 2026 | bayybrigas04 | Menyusun struktur proyek awal. *(lengkapi)* |
| 2 | 3 Des 2026 | *(isi)* | Migrasi dari prototipe Python ke web (JS) agar bisa di-deploy ke GitHub Pages. *(lengkapi)* |
| 3 | 4–10 Des 2026 | | |
| 4 | 11–17 Des 2026 | | |

## Keterbatasan

- Hanya satu tangan yang dilacak. Cahaya redup atau latar yang mirip warna kulit menurunkan akurasi.
- Menjepit dengan kelingking lebih sulit, jadi ambangnya dibuat lebih longgar (perlu kalibrasi per orang).
- Rekaman berformat `.webm` di Chrome/Firefox. Safari menghasilkan `.mp4`.
- Butuh internet saat pertama dibuka (MediaPipe dan model dimuat dari CDN).
- *(tambahkan hasil uji ketahanan: cahaya, jarak, lebih dari satu orang)*

## Bagian yang Dibantu AI

- Kerangka kode JavaScript awal (migrasi dari rencana Python) dibuat dengan bantuan Claude (Anthropic),
  lalu dipelajari, diuji, dan dikembangkan oleh masing-masing pemilik modul. *(rinci per bagian)*
- Ide interaksi (pinch 4 jari, closest-finger lock, Fever lewat telapak terbuka) dan rancangan pipeline berasal dari kelompok.

## Privasi

Semua pemrosesan kamera berjalan di browser pengguna. Tidak ada frame yang dikirim ke server. Rekaman hanya
dibuat jika pengguna menekan tombol rekam, dan file hanya tersimpan di perangkat pengguna.

## Sumber Aset

- MediaPipe Hand Landmarker: Google, Apache License 2.0. Dimuat dari CDN jsDelivr dan Google Storage.
- BGM: *(isi judul, pencipta, dan lisensi. Disarankan musik piano bebas royalti. Jika memakai "River Flows In You" karya Yiruma, cantumkan sumbernya dan bahwa penggunaan hanya untuk tugas kuliah.)*
- SFX hit/miss: *(isi sumber, atau "disintesis sendiri lewat Web Audio API" jika memakai suara cadangan)*

## Struktur Proyek

Semua path di README ini relatif terhadap folder `pinch-the-beat/`.

```text
pinch-the-beat/
├── index.html, css/style.css
├── js/
│   ├── main.js              # main loop & integrasi
│   ├── config.js            # semua konstanta kalibrasi
│   ├── tracking/            # camera, handTracker, geometry, pinchDetector, gestureDetector
│   ├── filter/              # tileEngine, effects, overlayRenderer
│   ├── audio/               # audioEngine, beatAnalyzer, synth (suara cadangan)
│   ├── recorder/            # recorder (MediaRecorder)
│   └── utils/               # perfMonitor (FPS & latensi)
├── assets/
│   ├── audio/               # lagu.wav, sfx_hit.wav, sfx_miss.wav
│   └── beatmaps/            # song1.json, song1_dummy.json
└── tools/                   # tap-to-record.html + tapToRecord.js
```
