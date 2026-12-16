# Pinch the Beat

**Pinch the Beat** adalah filter kamera interaktif berbentuk game ritme 4 jalur yang dimainkan tanpa menyentuh layar. Webcam membaca 21 titik *landmark* tangan lewat MediaPipe Hand Landmarker, lalu pemain menjepit (*pinch*) ibu jari dengan telunjuk, jari tengah, jari manis, atau kelingking untuk menekan dan menahan tuts yang jatuh mengikuti lagu. Semua proses berjalan di browser.

> **Mata kuliah:** Sistem Teknologi Multimedia (`IF25-40305`), Institut Teknologi Sumatera (ITERA)  
> **Aplikasi:** https://sigitkurnia05.github.io/Tubes-Sistem-Teknologi-Multimedia/  
> **Video demo:** https://youtu.be/KA0XNpBVXcA  
> **Teknologi:** HTML5, CSS3, JavaScript ES Modules (tanpa *build step*), MediaPipe Tasks Vision, Web Audio API, Canvas 2D, MediaRecorder API, `localStorage`

---

## Daftar Isi

- [Fitur](#fitur)
- [Katalog Lagu & Beatmap](#katalog-lagu--beatmap)
- [Cara Bermain & Pintasan Keyboard](#cara-bermain--pintasan-keyboard)
- [Arsitektur & Pipeline](#arsitektur--pipeline)
- [Menjalankan Secara Lokal](#menjalankan-secara-lokal)
- [Hasil Pengujian](#hasil-pengujian)
- [Struktur Proyek](#struktur-proyek)
- [Tim & Pembagian Modul](#tim--pembagian-modul)
- [Penggunaan AI](#penggunaan-ai)
- [Logbook Mingguan](#logbook-mingguan)
- [Sumber Pihak Ketiga & Lisensi](#sumber-pihak-ketiga--lisensi)
- [Privasi & Keterbatasan](#privasi--keterbatasan)

---

## Fitur

### Dua halaman: beranda dan arena
- **Beranda (`index.html`)**: halaman *parallax* berisi panduan gestur 5 jari (galeri *scroll* horizontal) dan daftar 7 lagu. Setiap kartu lagu langsung membuka arena dengan lagu tersebut.
- **Arena (`play.html`)**: halaman filter kamera. Dipisah dari beranda supaya efek *parallax* tidak ikut membebani saat bermain. Dekorasi lobi dimatikan otomatis (`body.is-live`) begitu kamera berjalan.

### Kontrol gestur

| Gestur | Landmark | Jalur | Warna | Fungsi |
| --- | --- | --- | --- | --- |
| Ibu jari (titik acuan) | `4` (`THUMB_TIP`) | - | Kuning `#ffd43b` | Dipertemukan dengan jari lain untuk menjepit |
| Ibu jari + telunjuk | `4` + `8` | 1 | Merah muda `#ff4d6d` | Tekan / tahan tuts jalur 1 |
| Ibu jari + jari tengah | `4` + `12` | 2 | Biru `#4dabf7` | Tekan / tahan tuts jalur 2 |
| Ibu jari + jari manis | `4` + `16` | 3 | Hijau `#51cf66` | Tekan / tahan tuts jalur 3 |
| Ibu jari + kelingking | `4` + `20` | 4 | Ungu `#b197fc` | Tekan / tahan tuts jalur 4 |
| Telapak terbuka ✋ | 4 jari lurus, tahan `0,2` dtk | - | Emas | Mulai lagu, aktifkan Fever + Shield, atau main lagi |

Deteksi jepitan tidak hanya membandingkan dua titik ujung jari. `pinchDetector.js` memakai **19 dari 21 landmark** (indeks `0` dan `3–20`):
- jarak antarbantalan jari (*pad-to-pad*) dari segmen ibu jari `4→3` ke segmen ujung jari `TIP→DIP` (`7, 11, 15, 19`);
- dinormalisasi dengan ukuran telapak (`WRIST 0` dan `MCP 5, 9, 13, 17`) agar tidak terpengaruh jarak tangan ke kamera;
- digabung dengan `worldLandmarks` 3D, dengan bobot sumbu Z yang menyesuaikan sudut telapak;
- ditambah kelengkungan jari (*curl*, lewat `PIP 6, 10, 14, 18`), *closest-finger lock*, dan *hysteresis* adaptif.

Hanya titik pangkal ibu jari (`1, 2`) yang tidak dipakai dalam perhitungan; keduanya tetap digambar di kerangka tangan.

### Tuts dan penilaian
- Ada tuts tekan (*tap*) dan tuts tahan (*hold note*, kolom `duration` di beatmap). Menahan sampai ekor habis memberi bonus `+150` (`+300` saat Fever). Lepas singkat di bawah `90 ms` (`HOLD_RELEASE_GRACE_SEC`) masih ditoleransi agar *jitter* kamera tidak memutus *hold*.
- Penilaian: `PERFECT` ≤ `120 ms` (300 poin), `GOOD` ≤ `220 ms` (100 poin), sisanya `MISS`. Bonus combo sampai `+50%`, dikali `×2` saat Fever.
- *Grade* akhir: S ≥ 93%, A ≥ 80%, B ≥ 65%, C di bawahnya. Rekor terbaik tiap lagu disimpan di `localStorage`.
- Beatmap disusun supaya tidak ada tuts lain selama *hold note* berjalan, jadi pemain tidak pernah dipaksa menjepit dua jari sekaligus.

### Efek

| Efek | Jenis | Pemicu |
| --- | --- | --- |
| Pinch Spark & popup | Visual dari posisi landmark | Jepitan tepat waktu dan bonus *hold* selesai |
| Beat Pulse | Visual reaktif audio (FFT `130–400 Hz` + RMS + EMA) | Energi musik: *vignette*, cincin, garis jalur, dan *zoom* kamera |
| Efek panggung (`stage.js`) | Visual | Lampu sorot ke jari yang menjepit, partikel bertingkat sesuai combo, dan 5 kepala hewan (rubah, kucing, katak, burung, kelinci) yang muncul di combo 10/25/50 dan setiap kelipatan 10 |
| Maskot kucing 360° (`mascot.js`) | Visual *reward* | Combo 10× tanpa miss: sepasang maskot berputar *pseudo-3D* mengikuti BPM, jalur berwarna pelangi |
| Fever + Shield | Visual + audio (*echo* pada BGM) | Telapak terbuka saat *gauge* penuh: skor ×2 selama 8 detik, *echo* (`feedback 0,20`, `wet 0,25`), dan perisai `0,75` dtk yang menjadikan tuts `PERFECT` agar combo tidak putus |
| Miss shake | Visual | Tuts terlewat lebih dari `0,22` dtk |
| Rekam video | MediaRecorder (`canvas.captureStream` + audio) | Tombol **⏺ Rekam** atau `R`, hasil diunduh sebagai `.webm`/`.mp4` |

---

## Katalog Lagu & Beatmap

Lagu bisa dipilih dari beranda, dari lobi arena, atau diganti lewat *dropdown* di *toolbar* tanpa memuat ulang halaman. Jeda *echo* Fever (`setEchoDelay`) dan penguat volume (`setBgmGain`) ikut menyesuaikan lagu yang aktif.

| # | Judul | Artis | BPM | Durasi | Ukuran | Beatmap | Not | *Hold* | Echo Fever | Catatan |
| :---: | --- | --- | :---: | :---: | :---: | --- | :---: | :---: | :---: | --- |
| 1 | River Flows in You | Yiruma | `79,5` | `~73 dtk` | `12,3 MB` | `song1.json` | 84 | 17 | `0,377 dtk` | Piano lembut, `gain: 2.5` tanpa *clipping* |
| 2 | Hindia (Everything U Are) | Hindia | `105` | `73 dtk` | `12,3 MB` | `song2.json` | 106 | 17 | `0,286 dtk` | Pop-indie dengan *hold* pada frasa vokal |
| 3 | Safe and Sound | Capital Cities | `118` | `73 dtk` | `12,3 MB` | `song3.json` | 118 | 19 | `0,254 dtk` | *Synth-pop*, pola jalur seimbang |
| 4 | Shut Up and Dance | WALK THE MOON | `128` | `82 dtk` | `13,8 MB` | `song4.json` | 142 | 21 | `0,234 dtk` | *Pop-rock* cepat, berakhir *fade-out* |
| 5 | Yamko Rambe Yamko | Lagu daerah Papua (remix EDM) | `124` | `85 dtk` | `14,3 MB` | `song5.json` | 146 | 21 | `0,242 dtk` | Aransemen EDM, *fade-in* & *fade-out* |
| 6 | inshallah | bbno$ | `126` | `76 dtk` | `12,8 MB` | `song6.json` | 133 | 19 | `0,238 dtk` | *Half-time groove*, *hold* di aksen frasa |
| 7 | what does the fox say | Ylvis | `128` | `75 dtk` | `12,6 MB` | `song7.json` | 126 | 21 | `0,234 dtk` | *Electropop* cepat |

Semua audio berformat `.wav` 44,1 kHz stereo dan disimpan di `pinch-the-beat/assets/audio/`.

---

## Cara Bermain & Pintasan Keyboard

1. Buka aplikasi di Google Chrome atau Microsoft Edge. Lihat panduan 5 jari di beranda, lalu pilih lagu atau klik **Mulai Bermain**.
2. Di arena, pilih lagu, klik **Mulai Kamera**, dan izinkan akses kamera.
3. Arahkan satu tangan ke kamera dari jarak `40–80 cm`, dengan cahaya dari depan yang cukup terang.
4. Buka telapak tangan ✋ selama `0,2` detik (atau tekan `Spasi`) untuk memulai hitung mundur 3 detik.
5. Jepit ibu jari dengan jari jalur yang sesuai saat tuts menyentuh garis hit. Untuk tuts panjang, tahan jepitan sampai ekornya habis.
6. Saat *gauge* Fever penuh, buka telapak lagi untuk mengaktifkan skor ×2 dan perisai.
7. Klik **⏺ Rekam** (atau `R`) untuk merekam permainan beserta suaranya, klik sekali lagi untuk berhenti dan mengunduh.

| Tombol | Fungsi |
| :---: | --- |
| `Spasi` | Sama seperti telapak terbuka: mulai, aktifkan Fever, atau main lagi |
| `P` | Jeda / lanjut (otomatis jeda saat pindah tab) |
| `Enter` | Mulai lagu dari awal |
| `Esc` | Kembali ke layar awal arena |
| `R` | Mulai / hentikan rekaman |
| `D` | Tampilkan / sembunyikan panel debug (`d_norm`, *curl*, status *lock*, offset) |
| `[` / `]` | Geser `INPUT_OFFSET` `−10 ms` / `+10 ms` |

---

## Arsitektur & Pipeline

Kamera, deteksi tangan, audio, render, dan perekaman semuanya diproses di browser pengguna. Tidak ada data yang dikirim ke server.

```text
Beranda (index.html + js/parallax.js) ──► pilih lagu ──► Arena (play.html + js/main.js)
                                                                │
Webcam ─► <video> (requestVideoFrameCallback) ─► MediaPipe Hand Landmarker (21 landmark 2D+Z & worldLandmarks 3D)
                                                                │
                      ┌─────────────────────────────────────────┴──────────────────────────┐
                      ▼                                                                    ▼
      PinchDetector (pinchDetector.js)                                     PalmGestureDetector
      • jarak pad-to-pad ibu jari ↔ TIP–DIP / ukuran telapak               (4 jari lurus, ibu jari menjauh,
      • fusi worldLandmarks 3D, bobot Z adaptif, curl jari                  tahan 0,2 dtk)
      • closest-finger lock + hysteresis adaptif, trigger langsung                 │ mulai / Fever
                      │ event jepit & status tahan                                 │
                      ▼                                                            ▼
AudioContext.currentTime ─► songTime ─► TileEngine (hit-window, hold note, skor, combo, Fever & Shield)
BGM (.wav) ─► AnalyserNode ─► BeatAnalyzer (130–400 Hz + RMS + EMA) ─────────────────────────────┐
                      │                                                                           │
                      ▼                                                                           ▼
        OverlayRenderer + EffectSystem + Stage (+ MascotAnimator) di Canvas 2D ◄──────────────────┘
                      │
        canvas.captureStream(30) + MediaStreamDestination ─► MediaRecorder ─► .webm / .mp4
```

### Keputusan desain
- **Kenapa *pinch*, bukan *air-tap*?** Kamera tunggal sulit mengukur gerakan maju ke arah kamera. Jarak ibu jari ke bantalan jari jauh lebih stabil, apalagi setelah dibagi ukuran telapak (`robustPalmSize3DNorm` / `robustPalmSize3D`) sehingga tidak bergantung pada jarak dan kemiringan tangan.
- **Jari tengah dan manis tidak tertukar.** Masalah ini muncul di awal pengujian. Solusinya: skor gabungan (jarak *pad-to-pad*, jarak ujung 2D, *curl*, dan kecepatan menutup), *closest-finger lock*, *hysteresis* adaptif, dan pemulihan *suppression* yang tidak bisa *deadlock*. Tidak ada lagi jeda konfirmasi; jepitan langsung terpicu di frame pertama.
- **Waktu mengikuti jam audio.** Posisi tuts dihitung dari `AudioContext.currentTime` (dikurangi `outputLatency`), bukan dari jumlah frame. Jadi meskipun FPS turun, tuts tetap sinkron dengan lagu. Keterlambatan kamera dikompensasi `INPUT_OFFSET`.
- **Menjaga FPS.** Arena dipisah dari beranda, kanvas dibatasi `1280×720`, *vignette* di-*cache* di kanvas *offscreen*, tidak memakai `shadowBlur` per tuts, dan interval deteksi menyesuaikan beban (`minDetectInterval` di `main.js`).

---

## Menjalankan Secara Lokal

Tidak perlu *build*. Jalankan server statis dari folder `pinch-the-beat/` (akses kamera butuh `localhost` atau HTTPS):

```bash
cd pinch-the-beat
npm start                    # http-server di port 8080
# atau
python -m http.server 8080
```

- Beranda: `http://localhost:8080/`
- Arena: `http://localhost:8080/play.html`
- Alat pembuat beatmap: `http://localhost:8080/tools/tap-to-record.html`

Saat pertama kali membuka arena, browser perlu internet untuk mengunduh runtime WASM dan model `hand_landmarker.task` dari CDN MediaPipe.

### Parameter utama ([js/config.js](pinch-the-beat/js/config.js))

| Konstanta | Nilai | Keterangan |
| --- | --- | --- |
| `PINCH_PRESS` | `[0.31, 0.35, 0.36, 0.37]` | Ambang jepit `d_norm` per jari (telunjuk, tengah, manis, kelingking) |
| `PINCH_RELEASE_GAP` | `0.07` | Selisih maksimum ambang lepas terhadap ambang tekan (*hysteresis*) |
| `PALM_HOLD_SEC` | `0.2` dtk | Lama telapak terbuka ditahan |
| `HIT_WINDOW_PERFECT` / `GOOD` | `0.12` / `0.22` dtk | Batas waktu penilaian |
| `INPUT_OFFSET` | `0.08` dtk | Kompensasi latensi kamera + deteksi, bisa digeser dengan `[` `]` |
| `HOLD_RELEASE_GRACE_SEC` | `0.09` dtk | Toleransi lepas singkat saat menahan *hold note* |
| `FEVER_DURATION_SEC` / `FEVER_SHIELD_SEC` | `8` / `0.75` dtk | Lama Fever dan lama perisai |
| `MASCOT_COMBO_THRESHOLD` | `10` | Combo tanpa miss untuk memunculkan maskot |
| `LOOKAHEAD_SEC` | `1.8` dtk | Lama tuts terlihat sebelum mencapai garis hit |

---

## Hasil Pengujian

Pengujian satu sesi penuh lagu **inshallah** (126 BPM) di perangkat uji tim, angka diambil dari layar hasil dan `perfMonitor.js`:

| Metrik | Hasil |
| --- | --- |
| Skor / *Grade* | `45.921` / **A** (rekor tertinggi lagu ini `46.919`) |
| Akurasi / *max combo* | `82,0%` / `62` |
| PERFECT / GOOD / MISS | `91` / `36` / `6` |
| FPS rata-rata / p5 | `25,1` / `15,0` |
| Latensi rata-rata / p95 | `68 ms` / `85 ms` |
| Latensi jepitan rata-rata | `66 ms` |

FPS turun saat banyak partikel muncul bersamaan dengan deteksi tangan, tetapi penilaian tetap akurat karena mengikuti jam audio. Kendala lain: cahaya redup atau *backlight* mengganggu pelacakan, dan jari manis serta kelingking sulit digerakkan terpisah pada tempo cepat (124–128 BPM). Pembahasan lengkap ada di laporan (`reports/latex/main.pdf`).

---

## Struktur Proyek

```text
Tubes-Sistem-Teknologi-Multimedia/
├── .github/workflows/deploy-pages.yml   # Deploy otomatis folder pinch-the-beat/ ke GitHub Pages
├── LICENSE                              # Lisensi MIT (khusus kode sumber)
├── README.md                            # Dokumentasi ini
├── reports/                             # Laporan akhir (LaTeX + PDF)
└── pinch-the-beat/                      # Isi web app yang di-deploy
    ├── index.html                       # Beranda parallax + panduan 5 jari + daftar lagu
    ├── play.html                        # Arena filter kamera
    ├── package.json                     # Skrip `npm start`
    ├── README.md                        # Peta modul singkat
    ├── css/
    │   ├── style.css                    # Tampilan beranda
    │   └── play.css                     # Tampilan arena
    ├── js/
    │   ├── config.js                    # Semua konstanta + katalog 7 lagu (CONFIG.SONGS)
    │   ├── parallax.js                  # Efek parallax & kartu lagu di beranda
    │   ├── main.js                      # Inisialisasi modul & main loop arena
    │   ├── tracking/                    # camera.js, handTracker.js, geometry.js, pinchDetector.js, gestureDetector.js
    │   ├── audio/                       # audioEngine.js, beatAnalyzer.js, synth.js
    │   ├── filter/                      # tileEngine.js, effects.js, overlayRenderer.js, stage.js, mascot.js
    │   ├── recorder/                    # recorder.js
    │   └── utils/                       # perfMonitor.js (FPS rata-rata/p5, latensi rata-rata/p95)
    ├── assets/
    │   ├── audio/                       # 7 lagu .wav
    │   ├── beatmaps/                    # song1.json – song7.json
    │   └── images/                      # hero-landing.avif, hero-guitarist.jpg, melody-wave.png, melody-clef.png,
    │                                    # guide-{thumb,index,middle,ring,pinky,palm}.jpg, mascot.png, mascot_back.png
    └── tools/                           # tap-to-record.html + tapToRecord.js (alat bantu membuat beatmap)
```

---

## Tim & Pembagian Modul

Kode dibagi per tahap pipeline. Tag `PIC: Anggota N` di kepala tiap berkas JS merujuk ke nomor anggota pada tabel ini.

| No. | Nama | NIM | GitHub | Modul utama | Tahap pipeline |
| :---: | --- | --- | --- | --- | --- |
| 1 | Sigit Kurnia Hartawan | `123140033` | [@SigitKurnia05](https://github.com/SigitKurnia05) | `js/tracking/` (kamera, MediaPipe, geometri, deteksi *pinch* & telapak), `js/main.js`, `js/config.js`, `js/filter/mascot.js`, workflow GitHub Pages | Input kamera → *landmark* → pengenalan gestur, lalu integrasi seluruh pipeline |
| 2 | Bayu Brigas Novaldi | `123140072` | [@bayybrigas04](https://github.com/bayybrigas04) | `js/filter/tileEngine.js`, `effects.js`, `overlayRenderer.js`, arena `play.html` + `css/play.css`, beranda `js/parallax.js` + aset gambar, laporan LaTeX | Logika permainan (penilaian, *hold*, Fever) → render filter di kanvas |
| 3 | Muhammad Romadhon Santoso | `123140031` | [@rmdnsantoso](https://github.com/rmdnsantoso) | `js/audio/`, `js/recorder/recorder.js`, `js/utils/perfMonitor.js`, `js/filter/stage.js`, `tools/`, aset audio & beatmap, kerangka awal `index.html` + `css/style.css` | Audio (BGM, jam lagu, *Beat Pulse*, *echo*) → keluaran (rekaman video) & pengukuran kinerja |

Penyusunan beatmap, penyetelan deteksi jari, dan dokumentasi dikerjakan bersama; riwayat lengkapnya bisa dilihat di *commit history*.

---

## Penggunaan AI

Ide interaksi (filter ritme *pinch-to-tap* 4 jari + telapak terbuka), pemilihan lagu, dan rancangan pipeline (kamera → *landmark* → gestur → logika permainan → efek → rekaman) adalah hasil diskusi kelompok. AI kami pakai sebagai alat bantu pada bagian-bagian berikut:

| Bagian | Bantuan AI | Yang dikerjakan tim |
| --- | --- | --- |
| *Debugging* & optimasi kode | Asisten AI (Claude Code) dipakai untuk melacak *bug* (misalnya jari tengah ↔ manis tertukar, artefak *deploy* GitHub Pages), menyarankan optimasi FPS, dan merapikan kode yang tidak terpakai | Menentukan perilaku yang diinginkan, menguji langsung di kamera, memilih dan menyetel nilai ambang akhir |
| Penyusunan beatmap | Skrip analisis audio dibantu AI untuk membuat draf ketukan awal | Menyesuaikan not dan *hold* per lagu sambil memainkannya |
| Aset gambar pendukung | Ilustrasi panduan 5 jari (`guide-*.jpg`) dibuat dengan Google Generative AI (metadata C2PA/SynthID tertanam di berkas) | Menentukan pose tangan yang dibutuhkan dan memilih hasil yang dipakai |

Semua kode dan teks hasil bantuan AI sudah kami baca, uji, dan sesuaikan sebelum dimasukkan ke repositori.

---

## Logbook Mingguan

| Minggu | Periode | Kegiatan |
| :---: | --- | --- |
| 1 | 19–26 Nov 2026 | Menentukan judul **Pinch the Beat** dan konsep filter ritme tanpa sentuhan. Merancang mekanisme *pinch-to-tap* 4 jalur, normalisasi ukuran telapak, *hysteresis*, *closest-finger lock*, dan gestur telapak terbuka untuk mulai dan Fever. Memilih lagu pertama (*River Flows in You*) dan membuat repositori. |
| 2 | 27 Nov – 3 Des 2026 | Memindahkan proyek ke web murni (ES Modules) dan menyiapkan deploy ke GitHub Pages. Membuat modul *tracking*, modul *filter* (tuts bergaya Piano Tiles, *hold note*, skor/combo/Fever, HUD FPS & latensi), serta modul audio dan rekaman. Membuat `tap-to-record.html`, beatmap `song1.json` awal, dan mematikan SFX hit/miss agar musik tidak tertutup. |
| 3 | 4–8 Des 2026 | Menambah pilihan lagu (`CONFIG.SONGS`), kartu lagu di intro, *dropdown* ganti lagu tanpa *reload*, dan 4 lagu baru (Hindia, Safe and Sound, Shut Up and Dance, Yamko Rambe Yamko) beserta beatmap dan jeda *echo* masing-masing. Alat `tap-to-record` dibuat bisa memilih lagu dari katalog. |
| 4 | 9 Des 2026 | Menambah lagu *inshallah* dan *what does the fox say*, menyamakan *loudness*, dan melunakkan *echo* Fever. Menambah `stage.js` (lampu sorot, partikel, kepala hewan) dan maskot kucing 360°. Membuat beranda *parallax* dan memisahkan arena ke `play.html`. Memperbaiki deteksi jari tengah & manis yang sering tertukar dengan fusi `worldLandmarks` 3D, skor *curl*, dan *hysteresis* adaptif. |
| 5 | 10–14 Des 2026 | Merapikan katalog menjadi 7 lagu dan menyusun ulang ketujuh beatmap (17–21 *hold note* per lagu, tanpa tumpang tindih). Menambah toleransi lepas *hold* 90 ms, umpan balik `LEPAS!`, efek progres *hold*, jeda/lanjut, *slider* volume, *progress bar*, indikator *Early/Late*, *Grade* S/A/B/C, serta penyimpanan rekor & `INPUT_OFFSET`. Melengkapi lisensi lagu. |
| 6 | 15–16 Des 2026 | Menyempurnakan deteksi menjadi jarak *pad-to-pad* (19 dari 21 landmark) dengan trigger langsung tanpa jeda konfirmasi. Pengujian akhir dan pengukuran FPS/latensi, video demo, laporan LaTeX, dan penyelarasan README dengan laporan. |

---

## Sumber Pihak Ketiga & Lisensi

Kode sumber dan beatmap buatan tim dilisensikan **MIT** (lihat [LICENSE](LICENSE)). Lisensi MIT **tidak** berlaku untuk lagu, Library, font, dan gambar pihak ketiga di bawah ini.

### Inspirasi konsep
- **Piano Tiles** (game ritme seluler): ide tuts yang jatuh di beberapa jalur. Tidak ada aset, nama, atau kode dari game tersebut yang dipakai.
- **Filter kamera interaktif** seperti efek AR di media sosial: ide bahwa gerakan tubuh di depan kamera langsung memicu efek visual.

### Library, API, dan font

| Sumber | Pembuat | Lisensi | Dipakai untuk |
| --- | --- | --- | --- |
| MediaPipe Tasks Vision `0.10.14` + model `hand_landmarker.task` | Google | Apache 2.0 | Deteksi 21 landmark tangan, dimuat dari CDN jsDelivr & Google Storage |
| Web Audio API, MediaRecorder, `getUserMedia`, Canvas 2D, `localStorage` | Standar W3C/WHATWG (bawaan browser) | - | Audio, rekaman, kamera, render, penyimpanan lokal |
| Google Fonts: Plus Jakarta Sans | Tokotype | SIL OFL 1.1 | Teks antarmuka |
| Google Fonts: Space Grotesk | Florian Karsten | SIL OFL 1.1 | Judul dan label |
| `http-server` (lewat `npm start`) | http-party | MIT | Server lokal saat pengembangan |

### Lagu (`pinch-the-beat/assets/audio/`)

Lagu dipakai hanya untuk keperluan pendidikan dan penilaian tugas besar, dalam bentuk potongan pendek (73–85 detik), tanpa monetisasi dan tanpa tombol unduh audio. Dasarnya UU No. 28 Tahun 2014 tentang Hak Cipta, Pasal 44 ayat (1) huruf a (penggunaan untuk pendidikan dengan menyebutkan sumber), dan Pasal 38 untuk lagu daerah sebagai ekspresi budaya tradisional.

| # | Karya (berkas) | Artis | Pencipta | Rilis | Pemegang hak | Status |
| :---: | --- | --- | --- | --- | --- | --- |
| 1 | *River Flows in You* (`River In You.wav`) | Yiruma | Yiruma (Lee Ru-ma) | 2001, *First Love* | Stomp Music / Sony Music Korea | All Rights Reserved |
| 2 | *Everything U Are* (`Hindia.wav`) | Hindia | Daniel Baskara Putra, Iga Massardi, Pradipta Beawiharta | 2025, *Doves, '25 on Blank Canvas* | Sun Eater | All Rights Reserved |
| 3 | *Safe and Sound* (`Safe and Sound.wav`) | Capital Cities | Ryan Merchant, Sebu Simonian | 2011/2013, *In a Tidal Wave of Mystery* | Lazy Hooks / Capitol Records | All Rights Reserved |
| 4 | *Shut Up and Dance* (`Shut Up and Dance.wav`) | WALK THE MOON | Ben Berger, Eli Maiman, Ryan McMahon, Nicholas Petricca, Kevin Ray, Sean Waugaman | 2014, *Talking Is Hard* | RCA Records (Sony Music) | All Rights Reserved |
| 5 | *Yamko Rambe Yamko*, remix EDM (`Yamko Rambe Yamko.wav`) | Aransemen remix modern | Lagu daerah Papua | Tradisional | Komposisi: negara (Pasal 38 UU Hak Cipta); rekaman remix: pemegang hak aransemen | EBT + hak terkait |
| 6 | *inshallah* (`Inshallah.wav`) | bbno$ | Alexander Leon Gumuchian (bbno$) dkk. | 2026, single | Independen / Broke | All Rights Reserved |
| 7 | *The Fox (What Does the Fox Say?)* (`What Does the Fox Say.wav`) | Ylvis | Bård Ylvisåker, Vegard Ylvisåker, Christian Løchstøer, Tor Erik Hermansen, Mikkel S. Eriksen, Nicholas Boundy | 2013, single | Concorde TV / Parlophone & Warner Music Norway | All Rights Reserved |

Jika pemegang hak keberatan, berkas audio terkait akan kami hapus. Tanpa berkas audio, permainan tetap bisa jalan karena `js/audio/synth.js` membuat musik sintetis sederhana dari beatmap. Siapa pun yang mem-*fork* proyek ini untuk keperluan publik atau komersial perlu mengganti berkas audio dengan musik berlisensi terbuka.

## Privasi & Keterbatasan

### Privasi
- Video kamera dan koordinat tangan hanya diproses di memori browser. Tidak ada video, foto, koordinat, atau *analytics* yang dikirim ke server.
- Kamera dibuka tanpa mikrofon.
- Rekaman hanya dibuat saat pengguna menekan **⏺ Rekam**, dan hasilnya langsung tersimpan di perangkat pengguna.

### Keterbatasan
- Hanya melacak satu tangan. Cahaya redup, *backlight*, atau latar yang warnanya mirip kulit membuat deteksi kurang stabil.
- Jangkauan jari manis dan kelingking berbeda tiap orang, jadi `PINCH_PRESS` di [js/config.js](pinch-the-beat/js/config.js) atau `INPUT_OFFSET` (tombol `[` `]`) mungkin perlu disesuaikan.
- Di perangkat uji, FPS rata-rata sekitar 25 saat banyak efek aktif bersamaan dengan deteksi tangan.
- Format rekaman tergantung dukungan *codec* browser (`.webm` di Chrome/Edge/Firefox, `.mp4` di Safari).
- Butuh internet saat pertama kali memuat runtime dan model MediaPipe.
