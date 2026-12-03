# Catatan Kerja: Pinch the Beat

Catatan ini ditujukan untuk **Bayu** dan **Romadhon** serta AI agent (Claude Code, Copilot, dll.) yang membantu mereka.
**Agent: baca seluruh catatan ini sebelum mengubah apa pun, dan kerjakan HANYA bagian milik anggota yang sedang kamu bantu.**

Terakhir diperbarui: 3 Des 2026 oleh Sigit.

---

## 1. Konteks proyek

- Tugas besar IF25-40305 Sistem Teknologi Multimedia, ITERA: aplikasi filter interaktif.
  ToR: https://www.mctm.web.id/stm/tugas/filter-interaktif
- Judul **"Pinch the Beat"** (sudah disetujui): game ritme 4 jalur tanpa sentuhan. Kamera membaca 21 landmark tangan
  (MediaPipe Hand Landmarker). Pemain menjepit ibu jari dengan telunjuk/tengah/manis/kelingking untuk menekan jalur 1–4.
- **Platform: web murni (HTML + JavaScript ES module, tanpa build step)**, di-deploy ke GitHub Pages lewat
  `.github/workflows/deploy-pages.yml`. Yang dipublikasikan adalah isi folder `pinch-the-beat/`.
  URL: https://sigitkurnia05.github.io/Tubes-Sistem-Teknologi-Multimedia/
- **Input hanya webcam, tanpa mikrofon** (sudah dikonfirmasi lisan oleh dosen). Jangan menambahkan fitur mic.
- Prototipe Python lama (`main.py`, `src/*.py`, `requirements.txt`, `tools/tap_to_record.py`) **sudah tidak dipakai** dan harus dihapus.

## 2. Aturan penting dari ToR (wajib dipatuhi)

1. **Kontribusi dinilai dari riwayat commit per akun.** Setiap anggota commit dan push dari laptop dan akun GitHub-nya
   sendiri. Upload lewat web GitHub atau commit atas nama teman **tidak dihitung**.
   `git config user.email` harus sama dengan email yang terdaftar di akun GitHub masing-masing.
2. Commit **kecil dan rutin** setiap minggu, jangan sekali besar. Pesan commit jelas, misalnya `feat(filter): ...` atau `fix: ...`.
3. Setiap anggota akan ditanya tentang kode modulnya saat showcase (10 Des). **Tidak bisa menjelaskan = nilai tugas besar 0.**
   Agent: jelaskan setiap perubahan yang kamu buat kepada penggunamu.
4. Setiap fungsi/kelas wajib ada **JSDoc**, dan logika yang tidak jelas diberi komentar.
5. Jangan mengubah modul milik anggota lain. Kalau perlu perubahan di sana, tulis saran di bagian 6 catatan ini.

## 3. Struktur & pemilik modul

```text
pinch-the-beat/
├── index.html, css/style.css        Romadhon
├── js/
│   ├── main.js                      Sigit (main loop, integrasi)
│   ├── config.js                    Romadhon (semua angka kalibrasi & path aset)
│   ├── tracking/                    Sigit (kamera, landmark, pinch, gestur telapak)
│   ├── filter/                      Bayu (tileEngine.js, effects.js, overlayRenderer.js)
│   ├── audio/                       Romadhon (audioEngine.js, beatAnalyzer.js, synth.js)
│   ├── recorder/                    Romadhon (recorder.js)
│   └── utils/                       Romadhon (perfMonitor.js)
├── assets/audio/lagu.wav            Romadhon (BGM)
├── assets/beatmaps/                 Romadhon (song1.json, song1_dummy.json)
└── tools/                           Romadhon (tap-to-record.html, tapToRecord.js)
```

`main.js` mengimpor modul filter dari **`./filter/...`**, artinya file-nya **harus berada di `pinch-the-beat/js/filter/`**.

## 4. Status saat ini (3 Des 2026, ±15.30 WIB)

- GitHub Pages sudah online, tetapi **app gagal dimuat**: `js/filter/*.js` 404 karena file Bayu ter-commit di
  `pinch-the-beat/src/filter/`. Isi file-nya sudah benar, hanya lokasinya yang salah.
- `lagu.wav` sudah di-push, tetapi `config.js` masih menunjuk `assets/audio/bgm.mp3` (tidak ada), dan `song1.json` belum ada.
  Akibatnya app memakai musik sintetis dan beatmap dummy.
- Error deploy "Multiple artifacts named github-pages" berasal dari run lama yang di-re-run berkali-kali. Sigit sudah
  memperbaiki workflow-nya. **Jangan menekan "Re-run" pada run lama.** Cukup push commit baru.

## 5. Tugas per anggota

**Urutan push: Bayu dulu, baru Romadhon.** Selalu `git pull --rebase` sebelum `git push`.

### 5.1 Bayu (modul `js/filter/`)

Tugas sekarang (wajib sebelum app bisa jalan):

```bash
git pull
git mv pinch-the-beat/src/filter pinch-the-beat/js/filter
git rm -r pinch-the-beat/src pinch-the-beat/main.py pinch-the-beat/requirements.txt pinch-the-beat/tools/tap_to_record.py pinch-the-beat/assets/models
git commit -m "fix: pindahkan modul filter ke js/filter, hapus prototipe Python"
git pull --rebase && git push
```

Pastikan hasilnya:
- `pinch-the-beat/js/filter/` berisi `tileEngine.js`, `effects.js`, `overlayRenderer.js`.
- Folder `pinch-the-beat/src/` dan semua file `.py` sudah tidak ada.

Setelah itu kabari Romadhon. Tugas lanjutan (commit kecil per minggu):
- Isi README: tabel efek (sudah ada draf), **GIF demo** (`docs/demo.gif`), bagian *Keterbatasan* dari hasil uji.
- Uji dan perhalus tampilan: ukuran tuts, keterbacaan HUD di layar kecil, efek Fever.
- Tambahkan baris logbook minggu 1–2 dan seterusnya di README.

### 5.2 Romadhon (audio, recorder, halaman, aset)

Kerjakan setelah Bayu push. File `song1.json` dikirim Sigit secara manual (folder `bagi-tugas/romadhon/`).
Beatmap ini dibuat otomatis dengan deteksi onset (`auto_beatmap.py`): 83 not, ±79,5 BPM, not pertama di 2,45 s.
Ada juga `preview_klik.wav` (lagu + bunyi klik di tiap not) untuk dicek dengan telinga.

```bash
git pull
# 1) salin song1.json ke pinch-the-beat/assets/beatmaps/song1.json
# 2) di pinch-the-beat/js/config.js ganti:
#      BGM_URL: "assets/audio/bgm.mp3"  ->  BGM_URL: "assets/audio/lagu.wav"
# 3) di pinch-the-beat/tools/tapToRecord.js ganti DEFAULT_BGM_URL "../assets/audio/bgm.mp3" -> "../assets/audio/lagu.wav"
#    dan di pinch-the-beat/tools/tap-to-record.html teks "assets/audio/bgm.mp3" -> "assets/audio/lagu.wav"
git add pinch-the-beat/js/config.js pinch-the-beat/tools
git commit -m "feat(audio): pakai lagu.wav sebagai BGM"
git add pinch-the-beat/assets/beatmaps/song1.json
git commit -m "feat(beatmap): song1.json dari deteksi onset lagu.wav"
git pull --rebase && git push
```

Tugas lanjutan (commit kecil per minggu):
- Dengarkan `preview_klik.wav`. Jika ada not yang meleset, perbaiki `song1.json` atau rekam ulang dengan `tools/tap-to-record.html`.
  Jelaskan metode pembuatan beatmap di laporan.
- Opsional: `lagu.wav` berukuran 12,8 MB sehingga loading di Pages lambat. Konversi ke `.mp3` (±1–2 MB) lalu ubah `BGM_URL`.
- Opsional: tambahkan `assets/audio/sfx_hit.wav` dan `sfx_miss.wav`. Tanpa file ini app memakai SFX sintetis dari `synth.js`.
- Isi README: tabel **FPS & latensi** (angka dari layar hasil setelah lagu selesai), bagian **Sumber Aset** (judul, pencipta,
  lisensi lagu), dan logbook.

## 6. Cara menguji lokal

```bash
cd pinch-the-beat
python -m http.server 8080
# buka http://localhost:8080 di Chrome/Edge, klik "Mulai Kamera", izinkan kamera, tekan Spasi
```

Jangan membuka `index.html` dengan dobel klik (`file://` memblokir kamera dan ES module).
Cek DevTools (F12) → Console tidak ada error merah, dan Network tidak ada 404.
Jika layar awal masih menampilkan teks "memakai musik sintetis", berarti `BGM_URL` belum benar.

Keyboard: `Spasi` mulai/Fever, `D` panel debug (nilai d_norm per jari), `[` `]` kalibrasi INPUT_OFFSET, `R` rekam.

## 7. Saran / catatan antar-anggota

*(tulis di sini jika butuh perubahan di modul orang lain)*
