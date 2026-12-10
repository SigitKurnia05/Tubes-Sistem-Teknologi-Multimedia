# Pinch the Beat

**Pinch the Beat** adalah filter interaktif berbasis web berbentuk game ritme 4 jalur (*Piano Tiles* tanpa sentuhan) yang berjalan 100% di browser. Kamera membaca 21 titik landmark tangan (*MediaPipe Hand Landmarker* 2D & 3D) secara *real-time*; pemain cukup menjepit ibu jari dengan telunjuk, jari tengah, jari manis, atau kelingking untuk menekan dan menahan tuts yang jatuh mengikuti ketukan serta lirik lagu.

> **Mata Kuliah:** Sistem Teknologi Multimedia (`IF25-40305`) — Institut Teknologi Sumatera (ITERA)  
> **Coba Aplikasi:** https://sigitkurnia05.github.io/Tubes-Sistem-Teknologi-Multimedia/  
> **Teknologi Inti:** HTML5 · CSS3 · JavaScript ES Modules (tanpa *build step*) · MediaPipe Tasks Vision · Web Audio API · Canvas 2D · MediaRecorder API

---

## Daftar Isi

- [Fitur & Mekanisme Utama](#fitur--mekanisme-utama)
- [Katalog Lagu & Beatmap (8 Lagu)](#katalog-lagu--beatmap-8-lagu)
- [Cara Bermain & Pintasan Keyboard](#cara-bermain--pintasan-keyboard)
- [Arsitektur Sistem & Pipeline Teknis](#arsitektur-sistem--pipeline-teknis)
- [Menjalankan Secara Lokal](#menjalankan-secara-lokal)
- [Struktur Proyek](#struktur-proyek)
- [Tim & Pembagian Modul](#tim--pembagian-modul)
- [Logbook Mingguan](#logbook-mingguan)
- [Etika Digital, Hak Cipta & Lisensi Aset](#etika-digital-hak-cipta--lisensi-aset)
- [Privasi & Keterbatasan](#privasi--keterbatasan)

---

## Fitur & Mekanisme Utama

### 1. Pemisahan Halaman Beranda Parallax & Arena 60 FPS
- **Beranda Interaktif (`index.html`)**: Menampilkan *hero parallax* konser terpusat dengan lapisan not melodi PNG simetris, galeri *scroll* horizontal interaktif **Panduan 5 Jari 3D**, serta etalase katalog 8 lagu dalam grid `4 × 2`.
- **Arena Filter Terpisah (`play.html`)**: Halaman permainan kamera dipisahkan dari efek *parallax* beranda agar GPU dan CPU fokus penuh mencapai target **60 FPS**. Lobi arena menampilkan latar konser, PNG melodi, chip jalur neon, dan indikator *equalizer* aktif yang otomatis dinonaktifkan (`display: none` + `body.is-live`) tepat saat kamera mulai berjalan sehingga beban dekorasi selama permainan bernilai **0 ms**.

### 2. Kontrol *Pinch-to-Tap* 4 Jalur & Gestur Telapak Terbuka (`✋`)

| Gestur / Jari | Landmark MediaPipe | Jalur | Warna Jalur | Fungsi Utama |
| --- | --- | --- | --- | --- |
| **Ibu Jari** (*Anchor*) | `LM 4` (`THUMB_TIP`) | — | Kuning (`#ffd43b`) | Titik kontak utama untuk menjepit jari jalur 1–4 |
| **Ibu Jari + Telunjuk** | `LM 4` + `LM 8` | Jalur 1 | Merah Muda (`#ff4d6d`) | Menekan & menahan tuts Jalur 1 |
| **Ibu Jari + Jari Tengah** | `LM 4` + `LM 12` | Jalur 2 | Biru (`#4dabf7`) | Menekan & menahan tuts Jalur 2 |
| **Ibu Jari + Jari Manis** | `LM 4` + `LM 16` | Jalur 3 | Hijau (`#51cf66`) | Menekan & menahan tuts Jalur 3 |
| **Ibu Jari + Kelingking** | `LM 4` + `LM 20` | Jalur 4 | Ungu (`#b197fc`) | Menekan & menahan tuts Jalur 4 |
| **Telapak Terbuka (5 Jari)** | 4 jari lurus (`0,2` dtk) | Global | Emas (`#ffd43b`) | Mulai lagu, aktifkan **Fever Mode ×2 + Shield**, atau main lagi |

### 3. Tuts Bergaya *Piano Tiles* & *Hold Note* (`duration`)
- Mendukung not pendek (*tap*) maupun not panjang (*hold note*) yang mengikuti nada vokal dan ketukan instrumen.
- Menahan jepitan hingga ekor *hold note* selesai memberikan bonus skor tambahan (`+50% SCORE_PERFECT × multiplier Fever`).
- **Aturan Ergonomi 1 Tangan**: Tidak ada not lain di jalur mana pun yang menumpang selama *hold note* aktif (`next.time >= prev.holdEnd + jeda lepas`), sehingga pemain tidak pernah dipaksa menjepit dua jari sekaligus.

### 4. Efek Interaktif & Perekaman

| Efek | Jenis | Pemicu |
| --- | --- | --- |
| **Pinch Spark & Popup** | Visual berbasis landmark tangan | Jepitan (*pinch*) tepat waktu (`PERFECT` ±120 ms / `GOOD` ±220 ms) dan bonus selesai tahan *hold note* |
| **Beat Pulse** | Visual berbasis audio (FFT `130–400 Hz` + RMS + EMA) | Otomatis mengikuti energi bass dan ketukan musik (*vignette*, cincin, dan sekat jalur) |
| **Efek Panggung (`stage.js`)** | Visual reaktif ringan (`~0,111 ms/frame`) | Lampu sorot mengikuti jari, simfoni partikel bertingkat sesuai combo, sapuan cahaya bass, hujan partikel Fever, serta maskot hewan prosedural |
| **Maskot Joget 360° & Mode Hype** | Visual *reward* berbasis *streak combo* & BPM | Aktif otomatis saat mencapai **10× combo tanpa miss**: sepasang maskot kucing berputar 360° sinkron BPM disertai jalur & tuts menyala penuh warna |
| **Fever Mode & Perisai Shockwave** | Visual + audio (*feedback delay / echo* sinkron BPM) + proteksi *streak* | Telapak terbuka `0,2` dtk saat *gauge* penuh: skor ×2 selama `8` dtk, gema musik bersih (`feedback 0,20`, `wet 0,25`), plus **perisai `0,75` dtk** yang menyapu not menjadi `PERFECT` agar combo tidak putus saat membuka tangan |
| **Miss Shake** | Visual | Tuts terlewat melewati batas *hit-window* (`> 0,22` dtk) |
| **Rekam Video Bersuara** | MediaRecorder (`canvas.captureStream` + Web Audio) | Tombol **⏺ Rekam** (`R`) menyimpan rekaman video + suara langsung ke perangkat (`.webm` / `.mp4`) |

---

## Katalog Lagu & Beatmap (8 Lagu)

Pemain dapat memilih lagu langsung dari beranda (`index.html`), layar lobi arena (`play.html`), maupun menggantinya kapan saja lewat *dropdown* *toolbar* tanpa memuat ulang halaman. Jeda *echo* Fever (`setEchoDelay`) dan penyeimbang volume (`setBgmGain`) otomatis menyesuaikan lagu aktif.

| # | Judul Lagu | Artis | BPM | Durasi | Format Audio | Beatmap | Jumlah Not | *Hold Note* | Echo Fever | Karakter Beatmap |
| :---: | --- | --- | :---: | :---: | :---: | --- | :---: | :---: | :---: | --- |
| 1 | **River Flows in You** | Yiruma | `79,5` | `~73 dtk` | `.wav` (`12,3 MB`) | `song1.json` | `85` | `14` | `0,377 dtk` | Melodi piano lembut & banyak not tahan ekspresif |
| 2 | **Hindia (Everything U Are)** | Hindia | `105` | `73 dtk` | `.wav` (`12,3 MB`) | `song2.json` | `124` | `1` | `0,286 dtk` | *Groove* drum & bass pop-indie stabil |
| 3 | **Safe and Sound** | Capital Cities | `118` | `73 dtk` | `.wav` (`12,3 MB`) | `song3.json` | `140` | `3` | `0,254 dtk` | *Synth-pop* energik terkunci ke ketukan *kick/snare* |
| 4 | **Shut Up and Dance** | WALK THE MOON | `128` | `82 dtk` | `.wav` (`13,8 MB`) | `song4.json` | `159` | `1` | `0,234 dtk` | *Pop-rock* tempo cepat dengan *fade-out* mulus |
| 5 | **Yamko Rambe Yamko** | Tradisional Papua (EDM Remix) | `124` | `85 dtk` | `.wav` (`14,3 MB`) | `song5.json` | `153` | `2` | `0,242 dtk` | Aransemen EDM ritmis dengan *fade-in* & *fade-out* |
| 6 | **inshallah** | bbno$ | `126` | `76 dtk` | `.wav` (`12,8 MB`) | `song6.json` | `141` | `1` | `0,238 dtk` | *Half-time groove* intro/verse + grid nol-jitter |
| 7 | **what does the fox say** | Ylvis | `128` | `75 dtk` | `.wav` (`12,6 MB`) | `song7.json` | `142` | `2` | `0,234 dtk` | *Electropop* cepat dengan pola jari anti-kusut |
| 8 | **Laskar Pelangi** | Nidji | `90,2` | `225 dtk` | `.mp3` (`5,15 MB`) | `song8.json` | `278` | **`47`** (`16,9%`) | `0,333 dtk` | **Uji coba *hold note* & DP *beat-tracking***: mengunci ketukan Kick–Snare (`1-2-3-4`) + lirik & nada tahan (`0,79–1,85 dtk`) |

> **Catatan Format Audio (`.mp3` vs `.wav`):** Web Audio API (`AudioContext.decodeAudioData`) mendukung `.mp3` secara *native* di seluruh browser modern. Untuk *Laskar Pelangi* versi penuh (`225` dtk), format `.mp3` hanya `5,15 MB` (jauh lebih ringan dibanding `.wav` penuh `~39,7 MB`) dengan kompensasi *gain* (`gain: 1.75`) di `js/config.js` agar *loudness* dan efek *Beat Pulse* setara dengan 7 lagu `.wav` yang dinormalkan ke `−9 LUFS`.

---

## Cara Bermain & Pintasan Keyboard

1. Buka aplikasi di **Google Chrome** atau **Microsoft Edge**, pelajari panduan 5 jari di beranda, lalu klik kartu lagu atau tombol **Mulai Bermain** untuk masuk ke arena (`play.html`).
2. Di arena, pilih salah satu dari 8 lagu lalu klik **Mulai Kamera** dan izinkan akses kamera.
3. Posisikan satu tangan menghadap kamera pada jarak `40–80 cm` dengan pencahayaan yang cukup terang dan latar belakang yang kontras dengan warna kulit.
4. Tahan **telapak tangan terbuka (`✋`)** selama `0,2` detik (atau tekan `Spasi`) untuk memulai hitung mundur 3 detik.
5. Jepit ibu jari dengan jari sesuai jalur saat tuts menyentuh garis hit bawah; tahan jepitan pada tuts panjang hingga garis ekornya selesai.
6. Saat *gauge* **Fever** penuh, buka telapak tangan (`✋`) untuk memicu skor ×2 dan perisai *Shockwave*.
7. Klik **⏺ Rekam** (atau tekan `R`) untuk merekam aksi permainan beserta audio, lalu klik lagi untuk berhenti dan mengunduh file video.

| Tombol | Fungsi |
| :---: | --- |
| `Spasi` | Mulai permainan / aktifkan **Fever Mode** saat *gauge* penuh |
| `Enter` | Mulai ulang lagu dari awal (**↻ Mulai Ulang**) |
| `Esc` | Kembali ke layar awal arena (**⌂ Menu**) |
| `R` | Mulai / hentikan perekaman video + audio |
| `D` | Tampilkan / sembunyikan panel debug (`d_norm` 3D, *curl*, status *lock*, offset) |
| `[` / `]` | Kalibrasi `INPUT_OFFSET` secara langsung (`−10 ms` / `+10 ms`) |

---

## Arsitektur Sistem & Pipeline Teknis

Seluruh pemrosesan visi komputer, audio, rendering, dan perekaman dijalankan **100% di sisi klien (*browser*)** agar latensi rendah dan data kamera tidak pernah meninggalkan perangkat pengguna.

```text
Beranda Parallax (index.html + js/parallax.js) ──► klik lagu / Mulai Bermain ──► Arena 60 FPS (play.html)
                                                                                        │
Webcam ─► <video> (requestVideoFrameCallback) ─► MediaPipe Hand Landmarker (21 landmark 2D & 3D world)
                                                            │
                        ┌───────────────────────────────────┴───────────────────────────────────┐
                        ▼                                                                       ▼
         PinchDetector 3D (js/tracking/pinchDetector.js)                        PalmGestureDetector
         • Fusi jarak 3D (worldLandmarks + landmarks.z)                         (4 jari lurus, tahan 0,2 dtk)
         • Jarak titik ke bantalan distal (TIP → 35% DIP)                                       │
         • Skor 3D + curl + kecepatan menutup                                                   │ start / Fever
         • Hysteresis adaptif + smart suppression + 1-frame confirm                             │
                        │ event pinch & status hold                                             │
                        ▼                                                                       ▼
AudioContext.currentTime ─► songTime ─► TileEngine (hit-window, hold note, skor, combo, Fever & Shield)
BGM (8 lagu .wav/.mp3, setBgmGain) ─► AnalyserNode ─► BeatAnalyzer (FFT 130–400 Hz + RMS + EMA) ──┐
                        │                                                                         │
                        ▼                                                                         ▼
          Stage + EffectSystem + OverlayRenderer (Canvas 2D 8 layer, tanpa shadowBlur) ◄──────────┘
                        │
          canvas.captureStream(30) + MediaStreamDestination ─► MediaRecorder ─► .webm / .mp4
```

### Keputusan Desain Teknis Utama
- **Mengapa *Pinch-to-Tap* 3D?** Kamera monokular biasa kurang akurat mendeteksi ketukan udara (*air-tap*) ke arah kamera. Mengukur jarak 3D ibu jari ke bantalan distal jari (`TIP → 35% DIP`) yang dinormalisasi terhadap ukuran telapak tangan (`robustPalmSize3D`) membuat deteksi tahan skala (*scale-invariant*) dan tahan kemiringan tangan (*anti-foreshortening*).
- **Solusi Anti-Tertukar Jari Tengah ↔ Manis**: Fusi `worldLandmarks` 3D, skor pemenang berbasis jarak absolut + *curl* + kecepatan menutup, *hysteresis* adaptif, *smart suppression*, dan konfirmasi ambiguitas maksimal 1 frame mencegah jari manis dan jari tengah saling tertukar atau gagal terdeteksi (*miss*) saat ketukan cepat.
- **Sinkronisasi Berbasis Jam Audio**: Posisi vertikal tuts selalu dihitung dari `AudioContext.currentTime` (dikoreksi `outputLatency` dan `INPUT_OFFSET`), bukan jumlah frame, sehingga tuts tidak pernah melenceng dari musik meskipun FPS kamera berfluktuasi.
- **Optimasi 60 FPS**: Pemisahan arena ke `play.html`, pembatasan kanvas maksimal `1280×720`, *cache* vignette offscreen di `overlayRenderer.js`, penghapusan `shadowBlur` per tuts, dan penonaktifan otomatis seluruh animasi lobi (`body.is-live`) saat kamera aktif.

---

## Menjalankan Secara Lokal

Tidak diperlukan proses *build* atau *bundler*. Jalankan server statis dari folder `pinch-the-beat/` (izin kamera di browser memerlukan `localhost` atau `HTTPS`):

```bash
cd pinch-the-beat
npm start
# atau dengan Python:
python -m http.server 8080
```

- **Beranda Parallax:** `http://localhost:8080/`
- **Arena Permainan Langsung:** `http://localhost:8080/play.html`
- **Alat Pembuat Beatmap:** `http://localhost:8080/tools/tap-to-record.html`

> Koneksi internet dibutuhkan saat pertama kali membuka arena untuk memuat runtime WASM & model `hand_landmarker.task` dari CDN MediaPipe.

### Parameter Kalibrasi Utama ([js/config.js](pinch-the-beat/js/config.js))

| Konstanta | Nilai Bawaan | Keterangan |
| --- | --- | --- |
| `PINCH_PRESS` | `[0.31, 0.35, 0.36, 0.37]` | Ambang jepitan `d_norm` pad-to-pad per jari `[Telunjuk, Tengah, Manis, Kelingking]` |
| `PINCH_RELEASE_GAP` | `0.07` | Celah pelepasan (*hysteresis*) maksimum untuk mencegah *double-tap* |
| `HIT_WINDOW_PERFECT` / `GOOD` | `0.12` dtk / `0.22` dtk | Toleransi ketepatan waktu tekan terhadap garis hit |
| `INPUT_OFFSET` | `0.08` dtk (`80 ms`) | Kompensasi latensi kamera + deteksi (bisa digeser lewat `[` dan `]`) |
| `LOOKAHEAD_SEC` | `1.8` dtk | Durasi tuts terlihat jatuh dari atas layar hingga garis hit |

---

## Struktur Proyek

```text
Tubes-Sistem-Teknologi-Multimedia/
├── LICENSE                                  # Lisensi MIT (berlaku khusus untuk kode sumber proyek)
├── README.md                                # Dokumentasi utama, logbook, & etika digital/lisensi
├── .github/workflows/deploy-pages.yml       # CI/CD deployment otomatis ke GitHub Pages
└── pinch-the-beat/
    ├── index.html                           # Beranda parallax & galeri panduan 5 jari
    ├── play.html                            # Arena filter kamera terpisah (target 60 FPS)
    ├── package.json                         # Skrip server lokal (`npm start`)
    ├── css/
    │   ├── style.css                        # Styling beranda parallax, galeri 5 jari, & grid lagu 4×2
    │   └── play.css                         # Styling arena 60 FPS & lobi konser (nonaktif saat live)
    ├── js/
    │   ├── config.js                        # Konstanta kalibrasi & katalog 8 lagu (`CONFIG.SONGS`)
    │   ├── parallax.js                      # Mesin parallax hemat CPU & scroll horizontal 5 jari
    │   ├── main.js                          # Integrasi pipeline & main loop permainan
    │   ├── tracking/                        # camera.js, handTracker.js, geometry.js, pinchDetector.js, gestureDetector.js
    │   ├── filter/                          # tileEngine.js, effects.js, mascot.js, stage.js, overlayRenderer.js
    │   ├── audio/                           # audioEngine.js, beatAnalyzer.js, synth.js
    │   ├── recorder/                        # recorder.js (MediaRecorder kanvas + Web Audio)
    │   └── utils/                           # perfMonitor.js (FPS rata-rata/p5 & latensi rata-rata/p95)
    ├── assets/
    │   ├── audio/                           # 7 lagu .wav + Laskar Pelangi.mp3
    │   ├── beatmaps/                        # song1.json s.d. song8.json
    │   └── images/                          # hero-landing.avif, hero-guitarist.jpg, melody-wave.png, melody-clef.png,
    │                                        # guide-thumb/index/middle/ring/pinky/palm.jpg, mascot.png, mascot_back.png
    └── tools/                               # tap-to-record.html & tapToRecord.js (alat bantu beatmap)
```

---

## Tim & Pembagian Modul

| Anggota | GitHub | Modul & Tanggung Jawab |
| --- | --- | --- |
| Sigit Kurnia Hartawan (`123140033`) | [@SigitKurnia05](https://github.com/SigitKurnia05) | Hand tracking (`js/tracking/`), integrasi main loop (`js/main.js`), CI/CD GitHub Pages |
| Bayu | [@bayybrigas04](https://github.com/bayybrigas04) | Engine permainan & hold note (`js/filter/tileEngine.js`), efek partikel & renderer Piano Tiles (`js/filter/`) |
| Muhammad Romadhon Santoso | [https://github.com/rmdmsantoso](https://github.com/rmdnsantoso) | Halaman web & styling (`index.html`, `play.html`, `css/`), mesin audio & beat analyzer (`js/audio/`), perekam (`js/recorder/`), perf monitor (`js/utils/`), aset audio & beatmap |

---

## Logbook Mingguan

| Minggu | Periode | Kegiatan |
| :---: | --- | --- |
| **1** | 19 – 26 Nov 2026 | **Perancangan Konsep & Mekanisme:** Diskusi kelompok menentukan judul **"Pinch the Beat"**, merumuskan konsep filter interaktif bergaya *Piano Tiles* tanpa sentuhan berbasis webcam (21 landmark tangan MediaPipe), merancang mekanisme *Pinch-to-Tap* 4 jalur (telunjuk, tengah, manis, kelingking terhadap ibu jari) beserta alasan teknis dibanding *air-tap*, merancang *scale-invariant normalization*, *hysteresis*, *closest-finger lock*, gestur telapak terbuka untuk mulai & Fever Mode, memilih lagu latar *River Flows in You*, serta inisialisasi repositori GitHub. |
| **2** | 27 Nov – 3 Des 2026 | **Implementasi Penuh Aplikasi Web (HTML/CSS/JS), Audio, & Deployment:**<br>• Memigrasikan rancangan proyek ke aplikasi web murni (ES Module tanpa *build step*) dan menyiapkan workflow deployment otomatis ke GitHub Pages.<br>• Membangun modul **Tracking** (`camera.js`, `handTracker.js`, `geometry.js`, `pinchDetector.js`, `gestureDetector.js`) dengan `requestVideoFrameCallback` untuk pengukuran latensi.<br>• Membangun modul **Filter & UI** (`tileEngine.js`, `effects.js`, `overlayRenderer.js`) dengan tampilan tuts bergaya *Piano Tiles*, dukungan *hold note* (`duration`), sistem skor/combo/Fever, serta panel HUD FPS dan latensi (`perfMonitor.js`).<br>• Membangun modul **Audio & Perekaman** (`audioEngine.js`, `beatAnalyzer.js`, `synth.js`, `recorder.js`) serta alat `tap-to-record.html` untuk pemetaan ketukan.<br>• Menyiapkan aset BGM awal (±73 detik) dan beatmap `song1.json` (85 not, 14 *hold note*), memperbaiki *stacking* UI tombol mulai kamera, serta menonaktifkan SFX hit/miss agar permainan terasa natural mengikuti musik. |
| **3** | 4 – 8 Des 2026 | **Penambahan Fitur Pilih Lagu & 4 Lagu Baru (Hindia, Safe and Sound, Shut Up and Dance, Yamko Rambe Yamko):**<br>• Menambahkan katalog lagu `CONFIG.SONGS` (`js/config.js`), kartu **Pilih Lagu** di layar intro, *dropdown* ganti lagu tanpa *reload* di *toolbar*, serta tampilan judul lagu aktif pada layar *Start* & *Result*.<br>• Menyesuaikan aset lagu pertama menjadi `River In You.wav` serta menambahkan 4 lagu baru format 44,1 kHz stereo WAV beserta beatmap terkunci ke beat bass/drum: `Hindia.wav` + `song2.json` (105 BPM, 73 dtk, 124 not), `Safe and Sound.wav` + `song3.json` (118 BPM, 73 dtk, 140 not), `Shut Up and Dance.wav` + `song4.json` (128 BPM, 82 dtk, 159 not, *fade-out* mulus), dan `Yamko Rambe Yamko.wav` + `song5.json` (124 BPM, 85 dtk, 153 not, *fade-in* & *fade-out* mulus), lengkap dengan penyesuaian dinamis jeda *echo* Fever (`setEchoDelay`).<br>• Memperbarui `tools/tap-to-record.html` agar mendukung pemilihan lagu preset dari `CONFIG.SONGS` dan membersihkan aset *dummy*. |
| **4** | 9 Des 2026 | **Penambahan Lagu Baru, Efek Panggung, Parallax Landing Page, & Audit Tracking 3D:**<br>• Menambahkan `Inshallah.wav` + `song6.json` (bbno$, 126 BPM, 76 dtk, 141 not) dan `What Does the Fox Say.wav` + `song7.json` (Ylvis, 128 BPM, 75 dtk, 142 not), menormalkan *loudness* ke `−9 LUFS`, serta menurunkan gema Fever (`feedback 0,20`, `wet 0,25`) agar tetap jernih.<br>• Menambahkan modul `js/filter/stage.js` (biaya render terukur `0,111 ms/frame`, yaitu `0,7%` dari anggaran 60 FPS) dengan lampu sorot jari, simfoni partikel, dan maskot hewan prosedural.<br>• Membangun **Parallax Landing Page** (`index.html`, `css/style.css`, `js/parallax.js`) dengan latar konser (`hero-landing.avif`), aset melodi PNG, serta galeri *scroll* horizontal **6 kartu panduan 3D 5 jari** (`guide-*.jpg`), dan memisahkan arena permainan ke `play.html` (`css/play.css`) agar bebas drop FPS.<br>• Melakukan audit & perbaikan mendalam `pinchDetector.js` dan `geometry.js` (fusi 3D `worldLandmarks`, jarak bantalan distal 35% TIP→DIP, skor *curl* + kecepatan menutup, *hysteresis* adaptif, dan *smart suppression*) untuk menyelesaikan masalah jari tengah & jari manis yang sempat tertukar/miss. |
| **5** | 10 Des 2026 | **Penambahan *Laskar Pelangi* (DP *Beat-Tracking* + 47 Hold Note) & Penyempurnaan UI/Etika Digital:**<br>• Menghapus lagu DPS dan merapikan penomoran beatmap, lalu menambahkan **Nidji — *Laskar Pelangi*** (`Laskar Pelangi.mp3`, `5,15 MB`, `90,2 BPM`, `225 dtk`) beserta `song8.json` hasil pelacakan ketukan DP (*dynamic programming* 331 ketukan *live-drummer*, `bestFluxLagMs = 0 ms`) + pola Kick–Snare & lirik (`278` not, **`47` *hold note*** = `16,9%`, durasi tahan `0,79–1,85 dtk`, 0 *overlap*, jarak transisi Manis↔Kelingking `≥ 606 ms`) serta dukungan `setBgmGain()` per lagu.<br>• Menambahkan inline SVG favicon di `index.html`, `play.html`, dan `tools/tap-to-record.html` untuk menghilangkan error `404 /favicon.ico`.<br>• Menengahkan komposisi hero parallax secara presisi dengan pembingkaian melodi simetris, menyelaraskan grid 8 lagu `4 × 2`, serta memperkaya lobi arena `play.html` dengan latar konser, PNG notes melayang, chip jalur neon, dan indikator *equalizer* aktif yang otomatis nonaktif saat kamera menyala (`body.is-live`).<br>• Melengkapi dokumentasi lisensi seluruh 8 lagu, pemisahan lisensi kode vs. aset pihak ketiga, dan pernyataan etika digital. |

---

## Etika Digital, Hak Cipta & Lisensi Aset

Sebagai wujud kesadaran **etika digital** dan penghormatan terhadap **Hak Kekayaan Intelektual (HKI)** dalam pengembangan karya multimedia akademik, proyek ini memisahkan secara tegas lisensi kode sumber dari hak cipta karya musik dan aset pihak ketiga.

### 1. Pemisahan Lisensi Kode Sumber vs. Aset Pihak Ketiga
- **Kode Sumber & Beatmap Orisinal**: Seluruh kode sumber (`*.html`, `*.css`, `*.js`) serta berkas pemetaan ketukan (`assets/beatmaps/*.json`) yang ditulis oleh tim pengembang dilisensikan di bawah **[MIT License](LICENSE)** (`Copyright © 2026 123140033-Sigit Kurnia Hartawan`).
- **Pengecualian Aset Pihak Ketiga**: Lisensi MIT **tidak berlaku** untuk berkas audio rekaman (`pinch-the-beat/assets/audio/*`), pustaka eksternal, font, maupun foto pihak ketiga. Siapa pun yang melakukan *fork*, modifikasi, atau distribusi ulang proyek ini untuk kepentingan publik/komersial **wajib menghapus berkas audio berhak cipta** dan menggantinya dengan audio berlisensi terbuka (mis. Creative Commons / *royalty-free*) atau menggunakan mode synthesizer bawaan (`js/audio/synth.js`).

### 2. Landasan Hukum & Prinsip Penggunaan Wajar Pendidikan
Penggunaan berkas lagu dalam repositori ini semata-mata dilakukan untuk keperluan **edukasi, demonstrasi algoritma pengolahan sinyal audio (*FFT Beat Pulse* & sinkronisasi *beatmap*), serta penilaian Tugas Besar Mata Kuliah Sistem Teknologi Multimedia (`IF25-40305`), Institut Teknologi Sumatera (ITERA)**, dengan berpedoman pada:

1. **UU No. 28 Tahun 2014 tentang Hak Cipta (Republik Indonesia) — Pasal 43 & Pasal 44 ayat (1) huruf a**: Pengambilan, penggandaan, atau pemanfaatan sebagian/seluruh ciptaan dengan mencantumkan sumber secara lengkap untuk kepentingan **pendidikan, penelitian, penulisan karya ilmiah, dan penyusunan laporan** sepanjang bersifat non-komersial dan tidak merugikan kepentingan ekonomi yang wajar dari Pencipta atau Pemegang Hak Cipta.
2. **UU No. 28 Tahun 2014 — Pasal 38 (Ekspresi Budaya Tradisional)**: Mengakui lagu daerah *Yamko Rambe Yamko* sebagai Ekspresi Budaya Tradisional (EBT) Papua yang hak ciptanya dipegang oleh Negara, sekaligus menghormati hak terkait atas rekaman/aransemen remix modern yang digunakan.
3. **Penghormatan Hak Moral (*Moral Rights*)**: Setiap karya dicantumkan judul asli, artis/penampil, pencipta/komposer, tahun rilis, dan label/pemegang hak rekaman secara lengkap dan transparan.
4. **Non-Komersial & Minimalisasi Distribusi**: Aplikasi tidak dimonetisasi (bebas iklan dan bayaran), tidak menyediakan fitur *streaming* musik terpisah atau tombol unduh audio mentah, serta membatasi durasi 7 dari 8 berkas audio menjadi potongan singkat (`73–85` detik). Khusus *Laskar Pelangi* (`225` detik) digunakan sementara sebagai studi uji coba pemetaan *hold note* panjang mengikuti struktur lirik penuh (Intro–Verse–Pre-Chorus–Chorus–Bridge–Outro).
5. **Komitmen *Notice & Takedown***: Apabila pencipta, penerbit, atau label rekaman mengajukan keberatan atas keberadaan berkas audio tertentu pada repositori akademik ini, tim berkomitmen segera menghapus berkas audio tersebut. Aplikasi telah dirancang dengan **synthesizer Web Audio lokal (`js/audio/synth.js`)** sehingga tetap dapat dijalankan sepenuhnya tanpa bergantung pada berkas audio pihak ketiga.

### 3. Daftar Lengkap Lisensi & Atribusi Lagu (`pinch-the-beat/assets/audio/`)

| # | Judul Karya & Berkas | Artis / Penampil | Pencipta / Komposer | Tahun & Album / Rilis | Label / Pemegang Hak Cipta | Status Lisensi | Cakupan Penggunaan Pendidikan |
| :---: | --- | --- | --- | --- | --- | --- | --- |
| 1 | ***River Flows in You***<br>(`River In You.wav`) | Yiruma | Yiruma (Lee Ru-ma) | 2001 · *First Love* | Stomp Music / Sony Music Korea | **All Rights Reserved** | Potongan `~73 dtk`, non-komersial edukasi |
| 2 | ***Everything U Are***<br>(`Hindia.wav`) | Hindia | Daniel Baskara Putra, Iga Massardi, Pradipta Beawiharta | 2025 · *Doves, '25 on Blank Canvas* | Sun Eater | **All Rights Reserved** | Potongan `73 dtk`, non-komersial edukasi |
| 3 | ***Safe and Sound***<br>(`Safe and Sound.wav`) | Capital Cities | Ryan Merchant, Sebu Simonian | 2011 / 2013 · *In a Tidal Wave of Mystery* | Lazy Hooks / Capitol Records | **All Rights Reserved** | Potongan `73 dtk`, non-komersial edukasi |
| 4 | ***Shut Up and Dance***<br>(`Shut Up and Dance.wav`) | WALK THE MOON | Ben Berger, Eli Maiman, Ryan McMahon, Nicholas Petricca, Kevin Ray, Sean Waugaman | 2014 · *Talking Is Hard* | RCA Records (Sony Music Entertainment) | **All Rights Reserved** | Potongan `82 dtk` (*fade-out*), non-komersial edukasi |
| 5 | ***Yamko Rambe Yamko*** *(EDM Remix)*<br>(`Yamko Rambe Yamko.wav`) | Aransemen EDM Remix modern | Lagu daerah tradisional Papua *(Ekspresi Budaya Tradisional)* | Tradisional (versi remix modern) | **Komposisi:** Negara RI (Pasal 38 UU Hak Cipta)<br>**Rekaman/Aransemen:** Pemegang hak aransemen terkait (**All Rights Reserved**) | **EBT + Hak Terkait Aransemen** | Potongan `85 dtk` (*fade-in/out*), non-komersial edukasi |
| 6 | ***inshallah***<br>(`Inshallah.wav`) | bbno$ | Alexander Leon Gumuchian (bbno$) dkk. | 2026 · Single | Independen / Broke | **All Rights Reserved** | Potongan `76 dtk` (+120 ms *lead-in*), non-komersial edukasi |
| 7 | ***The Fox (What Does the Fox Say?)***<br>(`What Does the Fox Say.wav`) | Ylvis | Bård Ylvisåker, Vegard Ylvisåker, Christian Løchstøer, Tor Erik Hermansen, Mikkel S. Eriksen, Nicholas Boundy | 2013 · Single (*I kveld med YLVIS*) | Concorde TV AS / 45th & 3rd Music LLC / Parlophone & Warner Music Norway | **All Rights Reserved** | Potongan `75 dtk` (+120 ms *lead-in*), non-komersial edukasi |
| 8 | ***Laskar Pelangi***<br>(`Laskar Pelangi.mp3`) | Nidji | Giring Ganesha & Nidji | 2008 · OST *Laskar Pelangi* | PT Musica Studio's | **All Rights Reserved** | Versi penuh `225 dtk` (uji coba *beatmap* lirik & 47 *hold note*), non-komersial edukasi |

### 4. Lisensi Pustaka, Font, & Aset Visual

| Aset / Pustaka | Sumber / Pembuat | Lisensi | Penggunaan dalam Proyek |
| --- | --- | --- | --- |
| **MediaPipe Tasks Vision (`0.10.14`) & Hand Landmarker** | Google LLC | **Apache License 2.0** | Deteksi 21 landmark tangan 2D/3D secara lokal via CDN jsDelivr & Google Storage |
| **Google Fonts (`Plus Jakarta Sans` & `Space Grotesk`)** | Tokotype / Florian Karsten (Google Fonts) | **SIL Open Font License 1.1** | Tipografi antarmuka beranda & arena |
| **Foto Latar Konser (`hero-landing.avif`)** | Unsplash (`photo-1603190287605-e6ade32fa852`) | **Unsplash License** | Latar belakang *hero parallax* dan lobi arena |
| **Ilustrasi Panduan 5 Jari (`guide-*.jpg`) & Aset Visual (`melody-*.png`, `mascot*.png`, `hero-guitarist.jpg`)** | Aset grafis/generatif pendukung proyek | Non-komersial akademik | Panduan interaktif 5 jari, dekorasi parallax, dan maskot combo |
| **Audio Cadangan (`js/audio/synth.js`)** | Tim Pinch the Beat (Web Audio API) | **MIT License** | Sintesis musik lokal bebas hak cipta apabila berkas audio tidak tersedia |

---

## Privasi & Keterbatasan

### Etika Privasi Data Kamera & Biometrik
- **100% *On-Device Processing***: Seluruh frame kamera dan data titik biometrik tangan diproses secara lokal di memori browser perangkat pengguna. Tidak ada video, foto, koordinat tangan, maupun pelacak (*analytics/telemetry*) yang dikirim ke server mana pun.
- **Perekaman Berbasis Persetujuan Eksplisit**: Perekaman layar + audio hanya berjalan ketika pengguna secara sadar menekan tombol **⏺ Rekam** (`R`), dan berkas hasil rekaman langsung disimpan ke perangkat pengguna sendiri.

### Keterbatasan Teknis
- Melacak **satu tangan** dalam satu waktu; pencahayaan redup, *backlight* kuat, atau latar belakang menyerupai warna kulit dapat menurunkan kestabilan deteksi landmark.
- Anatomi jangkauan jepitan jari manis & kelingking berbeda pada tiap orang sehingga nilai `PINCH_PRESS` di [js/config.js](pinch-the-beat/js/config.js) atau `INPUT_OFFSET` (tombol `[` `]`) dapat perlu disesuaikan.
- Format hasil rekaman mengikuti dukungan *codec* browser masing-masing (`.webm` di Chrome/Edge/Firefox, `.mp4` di Safari).
- Koneksi internet dibutuhkan saat pemuatan awal untuk mengunduh runtime WASM & model MediaPipe dari CDN.
