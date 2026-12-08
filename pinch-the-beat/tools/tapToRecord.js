/**
 * @file Alat bantu membuat beatmap: putar lagu, rekam waktu ketukan tombol 1–4,
 * lalu ekspor ke JSON `{ title, notes: [{time, lane}] }`.
 * PIC: Anggota 3.
 *
 * Waktu ketukan diambil dari jam AudioContext (bukan Date/setTimeout) dan dikoreksi
 * outputLatency, sehingga sama dengan basis waktu yang dipakai game.
 */

import { CONFIG } from "../js/config.js";

/** Pemetaan tombol keyboard ke jalur 1..4. */
const KEY_TO_LANE = { d: 1, f: 2, j: 3, k: 4, 1: 1, 2: 2, 3: 3, 4: 4 };

const $ = (id) => document.getElementById(id);
/** @type {AudioContext | null} */
let ctx = null;
let source = null;
let startAt = 0;
/** @type {{time:number, lane:number}[]} */
let notes = [];

for (const song of CONFIG.SONGS) {
  const opt = document.createElement("option");
  opt.value = `../${song.bgmUrl}`;
  opt.dataset.name = song.beatmapUrl.split("/").pop() || `${song.id}.json`;
  opt.textContent = `${song.title} (${song.subtitle})`;
  $("preset").appendChild(opt);
}

/**
 * Ambil lagu dari file yang dipilih, atau dari preset yang dipilih.
 * @returns {Promise<AudioBuffer>}
 */
async function loadSong() {
  const file = $("file").files[0];
  const presetUrl = $("preset").value || `../${CONFIG.BGM_URL}`;
  const data = file ? await file.arrayBuffer() : await (await fetch(presetUrl)).arrayBuffer();
  return ctx.decodeAudioData(data);
}

/** Waktu lagu saat ini (detik) yang sedang terdengar. */
function songTime() {
  return ctx.currentTime - startAt - (ctx.outputLatency || ctx.baseLatency || 0);
}

/** Tampilkan hasil sementara. */
function refresh() {
  $("info").textContent = `${notes.length} ketukan terekam.`;
  $("out").value = JSON.stringify({ title: "song1", notes }, null, 1);
}

$("start").onclick = async () => {
  ctx ??= new AudioContext({ latencyHint: "interactive" });
  await ctx.resume();
  try {
    const buffer = await loadSong();
    source?.stop();
    source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    startAt = ctx.currentTime + 0.2;
    source.start(startAt);
    notes = [];
    refresh();
  } catch (err) {
    $("info").textContent = `Gagal memuat lagu: ${err.message}`;
  }
};

$("stop").onclick = () => {
  source?.stop();
  source = null;
};

$("download").onclick = () => {
  const sel = $("preset").selectedOptions[0];
  const filename = sel?.dataset.name || "song.json";
  const title = filename.replace(/\.json$/i, "");
  const blob = new Blob([JSON.stringify({ title, notes }, null, 1)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
};

window.addEventListener("keydown", (e) => {
  const lane = KEY_TO_LANE[e.key.toLowerCase()];
  if (!lane || !source || e.repeat) return;
  notes.push({ time: Number(songTime().toFixed(3)), lane });
  const box = document.querySelector(`.lane[data-lane="${lane}"]`);
  box.classList.add("on");
  setTimeout(() => box.classList.remove("on"), 100);
  refresh();
});
