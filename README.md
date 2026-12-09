# Pinch the Beat

Filter interaktif berbentuk game ritme 4 jalur (*Piano Tiles* tanpa sentuhan) yang berjalan langsung di browser. Kamera membaca 21 titik tangan (*MediaPipe Hand Landmarker*) secara *real-time*; pemain menjepit ibu jari dengan telunjuk, tengah, manis, atau kelingking untuk menekan dan menahan tuts yang jatuh mengikuti irama lagu.

**🔗 Coba Aplikasi:** https://sigitkurnia05.github.io/Tubes-Sistem-Teknologi-Multimedia/

---

## Fitur & Mekanisme Utama

- **Kontrol Pinch-to-Tap (4 Jalur)**:
  - Jalur 1: Ibu jari + **Telunjuk**
  - Jalur 2: Ibu jari + **Jari Tengah**
  - Jalur 3: Ibu jari + **Jari Manis**
  - Jalur 4: Ibu jari + **Kelingking**
- **Tuts Bergaya Piano Tiles & Hold Note**: Mendukung ketukan pendek (*tap*) maupun ketukan panjang (*hold*) yang mengikuti irama lagu.
- **Pilih Lagu (Multi-Lagu)**: Pemain dapat memilih lagu langsung di layar intro maupun berpindah lagu kapan saja lewat *dropdown* di *toolbar* tanpa memuat ulang halaman (*River Flows in You* 79,5 BPM, *Hindia — Everything U Are* 105 BPM, *Safe and Sound* 118 BPM, *Shut Up and Dance* 128 BPM, *Yamko Rambe Yamko* 124 BPM, *DPS* 120 BPM, *inshallah* 126 BPM, dan *what does the fox say* 128 BPM), lengkap dengan jeda *echo* Fever yang otomatis menyesuaikan BPM lagu aktif.
- **Gestur Telapak Terbuka (✋)**: Tahan telapak tangan terbuka singkat (`0,2` detik) untuk memulai lagu, mengaktifkan **Fever Mode** saat *gauge* penuh (dilengkapi **perisai *Fever Shockwave* `0,75` detik** yang otomatis menyapu tuts menjadi `PERFECT` agar *streak* & maskot tidak terputus saat membuka tangan), atau main lagi di layar hasil.
- **Mulai Ulang & Menu**: tombol **↻ Mulai Ulang** (`Enter`) mengulang lagu dari awal kapan saja, **⌂ Menu** (`Esc`) kembali ke layar awal.
- **Rekam Video Bersuara**: Hasil kanvas (kamera + filter + HUD) digabung langsung dengan keluaran audio Web Audio API menjadi file `.webm` / `.mp4` di perangkat pengguna.

### Efek Interaktif

| Efek | Jenis | Pemicu |
| --- | --- | --- |
| **Pinch Spark & Popup** | Visual berbasis landmark tangan | Jepitan (*pinch*) tepat waktu (`PERFECT` / `GOOD`) dan bonus selesai tahan *hold note* |
| **Beat Pulse** | Visual berbasis audio (FFT 130–400 Hz + RMS + EMA) | Otomatis mengikuti energi dan ketukan musik (*vignette*, cincin, dan sekat jalur) |
| **Maskot Joget 360° & Warna Semangat (Hype)** | Visual reward berbasis streak combo & audio | Terbuka otomatis saat mencapai **10× combo tanpa miss**: sepasang maskot kucing muter 360° (*depan kiri → hadap belakang bintang ✨ → depan kanan → hadap belakang*) sinkron BPM lagu di sisi kiri & kanan jalur disertai efek warna menyala ke seluruh layar, jalur, & tuts (berpose heroik belakang saat *Fever Shockwave*, menghilang jika miss) |
| **Fever Mode & Perisai Shockwave** | Visual + efek audio (echo / *feedback delay* pada lagu) + proteksi streak | Telapak terbuka `0,2` dtk saat *gauge* penuh (jalur & tuts pelangi menyala, partikel ekstra, lagu bergema, skor ×2 selama 8 detik, plus perisai `0,75` dtk yang menyapu not jadi `PERFECT` agar combo tidak putus) |
| **Miss Shake** | Visual | Tuts terlewat melewati batas *hit-window* (`> 0,22` detik) |

---

## Cara Bermain

1. Buka aplikasi di **Chrome / Edge**, pilih lagu yang diinginkan, lalu klik **▶ Mulai Kamera** dan izinkan akses kamera (lagu juga dapat diganti kapan saja melalui *dropdown* di *toolbar* bawah).
2. Posisikan satu tangan menghadap kamera sekitar `40–80 cm` dari layar dengan pencahayaan yang cukup.
3. Tahan **telapak tangan terbuka ✋** (atau tekan `Spasi`) untuk memulai hitung mundur 3 detik.
4. Jepit ibu jari dengan jari yang sesuai saat tuts menyentuh garis bawah; tahan jepitan pada tuts panjang hingga garis ekornya selesai.
5. Ketika *gauge* **Fever** penuh, tahan telapak terbuka untuk mengaktifkan skor ×2.
6. Klik **⏺ Rekam** (atau tekan `R`) untuk merekam permainan, lalu klik kembali untuk berhenti dan mengunduh video.

**Pintasan Keyboard:** `Spasi` mulai / aktifkan Fever · `Enter` mulai ulang · `Esc` menu · `D` tampilkan panel debug (`d_norm` & offset) · `[` `]` kalibrasi `INPUT_OFFSET` (±10 ms) · `R` mulai/stop rekam.

---

## Arsitektur & Pipeline

Seluruh pemrosesan dilakukan di sisi klien (*browser*) agar latensi rendah dan video kamera tidak pernah keluar dari perangkat pengguna.

```text
Webcam ─► <video> ─► MediaPipe Hand Landmarker (VIDEO mode, 1 tangan, mirror x)
                                      │
          ┌───────────────────────────┴───────────────────────────┐
          ▼                                                       ▼
PinchDetector: d_norm = |tip_i - tip_4| / |lm9 - lm0|    PalmGestureDetector
(hysteresis + closest-finger lock)                       (4 jari lurus, tahan 0.2 s)
          │ event pinch & status hold                             │ trigger start / Fever
          ▼                                                       ▼
AudioContext.currentTime ─► songTime ─► TileEngine (hit-window, hold note, skor, Fever)
BGM (8 lagu .wav) ─► AnalyserNode ─► BeatAnalyzer (FFT 130-400 Hz + RMS + EMA) ──┐
          │                                                                    │
          ▼                                                                    ▼
  EffectSystem + OverlayRenderer (Canvas 8 layer bergaya Piano Tiles) ◄────────┘
          │
  canvas.captureStream() + MediaStreamDestination ─► MediaRecorder ─► .webm / .mp4
```

- **Mengapa *Pinch-to-Tap*?** Kamera 2D tunggal kurang akurat membaca kedalaman (sumbu Z) pada gerakan mengetuk udara (*air-tap*) secara cepat. Mengukur jarak 2D ujung jari ke ibu jari jauh lebih stabil dan responsif.
- **Tahan Skala (*Scale-Invariant*)**: Jarak jari dibagi ukuran telapak tangan (`|lm9 - lm0|`) serta dikoreksi *aspect ratio* agar ambang batas tetap konsisten saat tangan dekat maupun jauh dari kamera.
- **Anti *Double-Tap* & Salah Jari**: *Hysteresis* (`PINCH_PRESS` vs `+0.1` *release gap*) mencegah satu jepitan terbaca berulang akibat jitter, sementara *closest-finger lock* memilih satu jari paling dominan saat jari manis/kelingking ikut tertarik.
- **Sinkronisasi Berbasis Jam Audio**: Posisi tuts dihitung dari `AudioContext.currentTime`, bukan jumlah frame, sehingga tuts tetap sinkron dengan musik meskipun FPS kamera berubah.

---

## Menjalankan Secara Lokal

Tidak ada proses *build* karena aplikasi memakai HTML, CSS, dan JavaScript ES Module murni. Jalankan server statis dari folder `pinch-the-beat/` (akses kamera membutuhkan `localhost` atau HTTPS):

```bash
cd pinch-the-beat
npm start
# atau dengan Python:
python -m http.server 8080
```

Buka `http://localhost:8080` di browser (koneksi internet diperlukan saat pertama dibuka untuk memuat library & model MediaPipe dari CDN).

Alat bantu pembuat beatmap tersedia di `http://localhost:8080/tools/tap-to-record.html`.

---

## Tim & Pembagian Modul

| Anggota | GitHub | Modul & Tanggung Jawab |
| --- | --- | --- |
| Sigit Kurnia Hartawan (`123140033`) | [@SigitKurnia05](https://github.com/SigitKurnia05) | Hand tracking (`js/tracking/`), integrasi main loop (`js/main.js`), CI/CD GitHub Pages |
| Bayu | [@bayybrigas04](https://github.com/bayybrigas04) | Engine permainan & hold note (`js/filter/tileEngine.js`), efek partikel & renderer Piano Tiles (`js/filter/`) |
| Muhammad Romadhon Santoso | [https://github.com/rmdmsantoso](https://github.com/rmdnsantoso) | Halaman web & styling (`index.html`, `css/style.css`), mesin audio & beat analyzer (`js/audio/`), perekam (`js/recorder/`), perf monitor (`js/utils/`), aset audio & beatmap |

---

## Logbook Mingguan

| Minggu | Periode | Kegiatan |
| --- | --- | --- |
| **1** | 19 – 26 Nov 2026 | **Perancangan Konsep & Mekanisme:** Diskusi kelompok menentukan judul **"Pinch the Beat"**, merumuskan konsep filter interaktif bergaya *Piano Tiles* tanpa sentuhan berbasis webcam (21 landmark tangan MediaPipe), merancang mekanisme *Pinch-to-Tap* 4 jalur (telunjuk, tengah, manis, kelingking terhadap ibu jari) beserta alasan teknis dibanding *air-tap*, merancang *scale-invariant normalization*, *hysteresis*, *closest-finger lock*, gestur telapak terbuka untuk mulai & Fever Mode, memilih lagu latar *River Flows in You*, serta inisialisasi repositori GitHub. |
| **2** | 27 Nov – 3 Des 2026 | **Implementasi Penuh Aplikasi Web (HTML/CSS/JS), Audio, & Deployment:**<br>• Memigrasikan rancangan proyek ke aplikasi web murni (ES Module tanpa *build step*) dan menyiapkan workflow deployment otomatis ke GitHub Pages.<br>• Membangun modul **Tracking** (`camera.js`, `handTracker.js`, `geometry.js`, `pinchDetector.js`, `gestureDetector.js`) dengan `requestVideoFrameCallback` untuk pengukuran latensi.<br>• Membangun modul **Filter & UI** (`tileEngine.js`, `effects.js`, `overlayRenderer.js`) dengan tampilan tuts bergaya *Piano Tiles*, dukungan *hold note* (`duration`), sistem skor/combo/Fever, serta panel HUD FPS dan latensi (`perfMonitor.js`).<br>• Membangun modul **Audio & Perekaman** (`audioEngine.js`, `beatAnalyzer.js`, `synth.js`, `recorder.js`) serta alat `tap-to-record.html` untuk pemetaan ketukan.<br>• Menyiapkan aset BGM `lagu.wav` (±73 detik), menyusun beatmap `song1.json` (83 not, 14 *hold note*) dan `song1_dummy.json` (32 not, 8 *hold note*) berdasarkan analisa energi lagu.<br>• Melakukan integrasi, perbaikan *stacking* UI tombol mulai kamera (`css/style.css`), serta menonaktifkan SFX hit/miss agar permainan terasa natural mengikuti musik piano. |
| **3** | 4 – 8 Des 2026 | **Penambahan Fitur Pilih Lagu & 4 Lagu Baru (Hindia, Safe and Sound, Shut Up and Dance, Yamko Rambe Yamko):**<br>• Menambahkan katalog lagu `CONFIG.SONGS` (`js/config.js`), kartu **Pilih Lagu** di layar intro, *dropdown* ganti lagu tanpa *reload* di *toolbar*, serta tampilan judul lagu aktif pada layar *Start* & *Result*.<br>• Menyesuaikan aset lagu pertama menjadi `River In You.wav` serta menambahkan 4 lagu baru format 44,1 kHz stereo WAV beserta beatmap terkunci ke beat bass/drum: `Hindia.wav` + `song2.json` (105 BPM, 73 dtk, 124 not), `Safe and Sound.wav` + `song3.json` (118 BPM, 73 dtk, 140 not), `Shut Up and Dance.wav` + `song4.json` (128 BPM, 82 dtk, 159 not, *fade-out* mulus), dan `Yamko Rambe Yamko.wav` + `song5.json` (124 BPM, 85 dtk, 153 not, *fade-in* & *fade-out* mulus), lengkap dengan penyesuaian dinamis jeda *echo* Fever (`setEchoDelay`).<br>• Memperbarui alat `tools/tap-to-record.html` agar mendukung pemilihan lagu preset langsung dari `CONFIG.SONGS` dan membersihkan aset *dummy* yang tidak lagi dipakai. |
| **4** | 9 Des 2026 | **Penambahan 3 Lagu Baru (DPS, inshallah, what does the fox say) & Lapisan Efek Panggung:**<br>• Menambahkan tiga lagu beserta beatmap terkunci ke grid ketukan bulat nol-jitter hasil kalibrasi fase skala mikro, *half-time groove* intro/verse, serta pola jari anti-kusut (selalu masuk ulang dari Telunjuk/Tengah seusai jeda & *hold*): `DPS.wav` + `song6.json` (Weird Genius, 120 BPM, 80 dtk dari awal dengan *fade*, 105 not, 1 *hold*), `Inshallah.wav` + `song7.json` (bbno$, 126 BPM, 76 dtk, 141 not, 1 *hold*), dan `What Does the Fox Say.wav` + `song8.json` (Ylvis, 128 BPM, 75 dtk dari awal dengan *fade*, 142 not, 2 *hold*).<br>• Menormalkan *loudness* seluruh 8 lagu ke sekitar −9 LUFS dan mengurangi gema Fever (`feedback 0,20`, `wet 0,25` di `js/audio/audioEngine.js`) agar audio tetap jernih tanpa tumpang tindih pada lagu padat.<br>• Memastikan tidak ada not yang menumpang di dalam *hold* (aturan: selama tuts panjang ditahan, tidak ada not lain di jalur mana pun), sehingga pemain tidak perlu menggerakkan dua jari sekaligus.<br>• Menambahkan modul `js/filter/stage.js`: lampu sorot panggung yang mengikuti jari, simfoni partikel yang naik tingkat mengikuti combo, sapuan cahaya diagonal yang bereaksi terhadap energi bass, hujan partikel saat Fever, serta maskot hewan (rubah, kucing, katak, burung, kelinci) yang digambar langsung dengan canvas tanpa berkas gambar.<br>• Biaya render lapisan panggung terukur 0,111 ms per frame, yaitu 0,7% dari anggaran 60 FPS. |

---

## Struktur Proyek

```text
pinch-the-beat/
├── index.html                   # Halaman utama & kanvas stage
├── css/style.css                # Tata letak stage, layar intro, & tombol rekam
├── js/
│   ├── main.js                  # Integrasi pipeline & main loop
│   ├── config.js                # Konstanta kalibrasi (threshold, hit-window, offset, daftar lagu `SONGS`)
│   ├── tracking/                # camera.js, handTracker.js, geometry.js, pinchDetector.js, gestureDetector.js
│   ├── filter/                  # tileEngine.js, effects.js, mascot.js, stage.js, overlayRenderer.js
│   ├── audio/                   # audioEngine.js, beatAnalyzer.js, synth.js
│   ├── recorder/                # recorder.js (MediaRecorder canvas + Web Audio)
│   └── utils/                   # perfMonitor.js (FPS rata-rata/p5 & latensi rata-rata/p95)
├── assets/
│   ├── audio/                   # River In You.wav, Hindia.wav, Safe and Sound.wav, Shut Up and Dance.wav,
│   │                            # Yamko Rambe Yamko.wav, DPS.wav, Inshallah.wav, What Does the Fox Say.wav
│   ├── beatmaps/                # song1.json s.d. song8.json
│   └── images/                  # mascot.png (depan) & mascot_back.png (belakang heroik)
└── tools/                       # tap-to-record.html & tapToRecord.js
```

---

## Privasi, Keterbatasan & Lisensi Aset

### Privasi
Semua pemrosesan kamera berjalan sepenuhnya secara lokal di browser pengguna. Tidak ada frame kamera yang diunggah ke server. Rekaman video hanya dibuat jika pengguna menekan tombol rekam dan diunduh langsung ke perangkat pengguna.

### Keterbatasan
- Melacak satu tangan dalam satu waktu; pencahayaan redup atau latar belakang mirip warna kulit dapat menurunkan akurasi deteksi landmark.
- Jangkauan jepitan jari kelingking terhadap ibu jari berbeda pada tiap orang sehingga ambang `PINCH_PRESS` di `js/config.js` dapat perlu dikalibrasi.
- Format rekaman mengikuti dukungan browser (`.webm` di Chrome/Edge/Firefox, `.mp4` di Safari).
- Koneksi internet dibutuhkan saat pertama membuka aplikasi untuk memuat runtime & model MediaPipe dari CDN.

### Sumber Aset & Lisensi
- **BGM 1 — *"River Flows in You"***: Karya komposer **Yiruma** (album *First Love*, 2001). Seluruh hak cipta dimiliki oleh pemegang haknya (**All Rights Reserved** — Yiruma / Stomp Music / Sony Music Entertainment). File audio (`River In You.wav`, potongan 73 detik) digunakan secara **non-komersial** semata-mata untuk keperluan edukasi dan tugas besar mata kuliah Sistem Teknologi Multimedia (IF25-40305), Institut Teknologi Sumatera (ITERA).
- **BGM 2 — *"Everything U Are"***: Karya **Hindia** (Baskara Putra / Sun Eater). Seluruh hak cipta dimiliki oleh pemegang haknya (**All Rights Reserved**). File audio (`Hindia.wav`, potongan 73 detik) digunakan secara **non-komersial** semata-mata untuk keperluan edukasi dan tugas besar mata kuliah Sistem Teknologi Multimedia (IF25-40305), Institut Teknologi Sumatera (ITERA).
- **BGM 3 — *"Safe and Sound"***: Karya **Capital Cities** (Lazy Hooks / Capitol Records). Seluruh hak cipta dimiliki oleh pemegang haknya (**All Rights Reserved**). File audio (`Safe and Sound.wav`, potongan 73 detik) digunakan secara **non-komersial** semata-mata untuk keperluan edukasi dan tugas besar mata kuliah Sistem Teknologi Multimedia (IF25-40305), Institut Teknologi Sumatera (ITERA).
- **BGM 4 — *"Shut Up and Dance"***: Karya **WALK THE MOON** (RCA Records). Seluruh hak cipta dimiliki oleh pemegang haknya (**All Rights Reserved**). File audio (`Shut Up and Dance.wav`, potongan 82 detik) digunakan secara **non-komersial** semata-mata untuk keperluan edukasi dan tugas besar mata kuliah Sistem Teknologi Multimedia (IF25-40305), Institut Teknologi Sumatera (ITERA).
- **BGM 5 — *"Yamko Rambe Yamko" (EDM Remix)***: Lagu daerah Papua (tradisional) versi aransemen EDM Remix modern. Seluruh hak cipta rekaman dan aransemen dimiliki oleh pemegang haknya (**All Rights Reserved**). File audio (`Yamko Rambe Yamko.wav`, potongan 85 detik) digunakan secara **non-komersial** semata-mata untuk keperluan edukasi dan tugas besar mata kuliah Sistem Teknologi Multimedia (IF25-40305), Institut Teknologi Sumatera (ITERA).
- **BGM 6 — *"DPS"***: Karya **Weird Genius** (EDM, 2016). Seluruh hak cipta dimiliki oleh pemegang haknya (**All Rights Reserved**). File audio (`DPS.wav`, potongan 80 detik mulai menit 1:50 dengan keheningan 120 ms di awal) digunakan secara **non-komersial** semata-mata untuk keperluan edukasi dan tugas besar mata kuliah Sistem Teknologi Multimedia (IF25-40305), Institut Teknologi Sumatera (ITERA).
- **BGM 7 — *"inshallah"***: Karya **bbno$** (Zero Day Records, 2026). Seluruh hak cipta dimiliki oleh pemegang haknya (**All Rights Reserved**). File audio (`Inshallah.wav`, potongan 76 detik dari awal lagu dengan keheningan 120 ms di awal) digunakan secara **non-komersial** semata-mata untuk keperluan edukasi dan tugas besar mata kuliah Sistem Teknologi Multimedia (IF25-40305), Institut Teknologi Sumatera (ITERA).
- **BGM 8 — *"The Fox (What Does the Fox Say?)"***: Karya **Ylvis** (WM Norway, 2013). Seluruh hak cipta dimiliki oleh pemegang haknya (**All Rights Reserved**). File audio (`What Does the Fox Say.wav`, potongan 75 detik dengan keheningan 120 ms di awal) digunakan secara **non-komersial** semata-mata untuk keperluan edukasi dan tugas besar mata kuliah Sistem Teknologi Multimedia (IF25-40305), Institut Teknologi Sumatera (ITERA).
- **MediaPipe Hand Landmarker**: Dikembangkan oleh Google, dilisensikan di bawah **Apache License 2.0**, dimuat melalui CDN jsDelivr dan Google Storage.
- **Audio Cadangan**: Disintesis secara lokal menggunakan Web Audio API (`js/audio/synth.js`) apabila file audio tidak tersedia.
