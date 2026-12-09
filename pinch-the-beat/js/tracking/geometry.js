/**
 * @file Utilitas geometri landmark tangan dan indeks titik MediaPipe yang dipakai.
 * PIC: Anggota 1.
 */

/** Indeks landmark MediaPipe Hand (21 titik). */
export const LM = Object.freeze({
  WRIST: 0,
  THUMB_CMC: 1,
  THUMB_MCP: 2,
  THUMB_IP: 3,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_PIP: 6,
  INDEX_DIP: 7,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_PIP: 10,
  MIDDLE_DIP: 11,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_PIP: 14,
  RING_DIP: 15,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_PIP: 18,
  PINKY_DIP: 19,
  PINKY_TIP: 20,
});

/** Ujung jari untuk jalur 1..4 (indeks array 0..3). */
export const LANE_FINGER_TIPS = [LM.INDEX_TIP, LM.MIDDLE_TIP, LM.RING_TIP, LM.PINKY_TIP];

/** Sendi DIP (ujung ruas distal) jari untuk jalur 1..4 (indeks array 0..3). */
export const LANE_FINGER_DIPS = [LM.INDEX_DIP, LM.MIDDLE_DIP, LM.RING_DIP, LM.PINKY_DIP];

/** Sendi PIP jari untuk jalur 1..4 (indeks array 0..3). */
export const LANE_FINGER_PIPS = [LM.INDEX_PIP, LM.MIDDLE_PIP, LM.RING_PIP, LM.PINKY_PIP];

/** Pangkal (sendi MCP) jari untuk jalur 1..4 (indeks array 0..3). */
export const LANE_FINGER_MCPS = [LM.INDEX_MCP, LM.MIDDLE_MCP, LM.RING_MCP, LM.PINKY_MCP];

/** Rantai 4 sendi [MCP, PIP, DIP, TIP] per jalur 0..3 untuk hitung kelengkungan (curl) jari. */
export const LANE_FINGER_CHAINS = [
  [LM.INDEX_MCP, LM.INDEX_PIP, LM.INDEX_DIP, LM.INDEX_TIP],
  [LM.MIDDLE_MCP, LM.MIDDLE_PIP, LM.MIDDLE_DIP, LM.MIDDLE_TIP],
  [LM.RING_MCP, LM.RING_PIP, LM.RING_DIP, LM.RING_TIP],
  [LM.PINKY_MCP, LM.PINKY_PIP, LM.PINKY_DIP, LM.PINKY_TIP],
];

/** Pasangan [ujung, sendi PIP] untuk mengecek apakah jari lurus. */
export const FINGER_TIP_PIP = [
  [LM.INDEX_TIP, LM.INDEX_PIP],
  [LM.MIDDLE_TIP, LM.MIDDLE_PIP],
  [LM.RING_TIP, LM.RING_PIP],
  [LM.PINKY_TIP, LM.PINKY_PIP],
];

/** Garis kerangka tangan untuk digambar. */
export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

/**
 * Jarak Euclid 2D antara dua landmark.
 * Koordinat x dikali aspect ratio karena x dan y dinormalisasi terhadap lebar dan tinggi
 * yang berbeda; tanpa koreksi ini jarak horizontal di frame 16:9 terbaca lebih pendek.
 * @param {{x:number,y:number}} a
 * @param {{x:number,y:number}} b
 * @param {number} aspect Lebar / tinggi frame.
 * @returns {number}
 */
export function dist2D(a, b, aspect) {
  return Math.hypot((a.x - b.x) * aspect, a.y - b.y);
}

/**
 * Ukuran telapak tangan = jarak pergelangan (0) ke pangkal jari tengah (9).
 * Dipakai sebagai pembagi agar jarak pinch tidak bergantung jauh-dekatnya tangan dari kamera.
 * @param {Array<{x:number,y:number}>} lm 21 landmark.
 * @param {number} aspect
 * @returns {number}
 */
export function palmSize(lm, aspect) {
  return dist2D(lm[LM.WRIST], lm[LM.MIDDLE_MCP], aspect);
}

/**
 * Jarak Euclid 3D isotropik antara dua landmark (dipakai untuk MediaPipe `worldLandmarks` dalam meter).
 * @param {{x:number,y:number,z?:number}} a
 * @param {{x:number,y:number,z?:number}} b
 * @returns {number}
 */
export function dist3D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));
}

/**
 * Jarak Euclid 3D ternormalisasi pada frame kamera (sumbu z MediaPipe memakai skala lebar gambar).
 * @param {{x:number,y:number,z?:number}} a
 * @param {{x:number,y:number,z?:number}} b
 * @param {number} aspect Lebar / tinggi frame.
 * @param {number} [zWeight=0.75] Bobot kedalaman z terhadap bidang layar.
 * @returns {number}
 */
export function dist3DNorm(a, b, aspect, zWeight = 0.75) {
  return Math.hypot((a.x - b.x) * aspect, a.y - b.y, ((a.z ?? 0) - (b.z ?? 0)) * aspect * zWeight);
}

/**
 * Ukuran telapak tangan 3D pada koordinat metrik (`worldLandmarks`).
 * @param {Array<{x:number,y:number,z?:number}>} wlm 21 world landmark.
 * @returns {number}
 */
export function palmSize3D(wlm) {
  return dist3D(wlm[LM.WRIST], wlm[LM.MIDDLE_MCP]);
}

/**
 * Ukuran telapak tangan 3D ternormalisasi pada frame gambar (tahan kemiringan tangan ke kamera).
 * @param {Array<{x:number,y:number,z?:number}>} lm 21 landmark.
 * @param {number} aspect
 * @param {number} [zWeight=0.75]
 * @returns {number}
 */
export function palmSize3DNorm(lm, aspect, zWeight = 0.75) {
  return dist3DNorm(lm[LM.WRIST], lm[LM.MIDDLE_MCP], aspect, zWeight);
}

/**
 * Skala telapak 3D yang lebih tahan jitter: rata-rata 3 tulang metakarpal utama (telunjuk, tengah, manis).
 * Tetap dalam skala yang setara dengan `palmSize3D` (~9 cm pada tangan dewasa).
 * @param {Array<{x:number,y:number,z?:number}>} wlm
 * @returns {number}
 */
export function robustPalmSize3D(wlm) {
  const w = wlm[LM.WRIST];
  return (dist3D(w, wlm[LM.INDEX_MCP]) + dist3D(w, wlm[LM.MIDDLE_MCP]) + dist3D(w, wlm[LM.RING_MCP])) / 3;
}

/**
 * Skala telapak 3D ternormalisasi pada frame kamera (rata-rata 3 metakarpal, tahan kemiringan pitch/yaw).
 * @param {Array<{x:number,y:number,z?:number}>} lm
 * @param {number} aspect
 * @param {number} [zWeight=0.55]
 * @returns {number}
 */
export function robustPalmSize3DNorm(lm, aspect, zWeight = 0.55) {
  const w = lm[LM.WRIST];
  return (
    dist3DNorm(w, lm[LM.INDEX_MCP], aspect, zWeight) +
    dist3DNorm(w, lm[LM.MIDDLE_MCP], aspect, zWeight) +
    dist3DNorm(w, lm[LM.RING_MCP], aspect, zWeight)
  ) / 3;
}

/**
 * Jarak 3D terpendek dari titik `p` (ujung ibu jari) ke segmen bantalan distal jari (`tip` ke `padRatio` menuju `dip`).
 * Saat jari tidak menjepit (DIP lebih jauh dari ibu jari), `t` ter-clamp ke 0 sehingga hasilnya persis `dist3D(p, tip)`.
 * Saat jari tengah/manis menjepit pad-to-pad (sedikit melewati ujung), proyeksi ke segmen menangkap kontak sebenarnya.
 * @param {{x:number,y:number,z?:number}} p
 * @param {{x:number,y:number,z?:number}} tip
 * @param {{x:number,y:number,z?:number}} dip
 * @param {number} [padRatio=0.35]
 * @returns {number}
 */
export function distPointToDistalPad3D(p, tip, dip, padRatio = 0.35) {
  const ax = tip.x, ay = tip.y, az = tip.z ?? 0;
  const abx = (dip.x - ax) * padRatio;
  const aby = (dip.y - ay) * padRatio;
  const abz = ((dip.z ?? 0) - az) * padRatio;
  const ab2 = abx * abx + aby * aby + abz * abz;
  const pz = p.z ?? 0;
  const t = ab2 > 1e-9
    ? Math.max(0, Math.min(1, ((p.x - ax) * abx + (p.y - ay) * aby + (pz - az) * abz) / ab2))
    : 0;
  return Math.hypot(p.x - (ax + t * abx), p.y - (ay + t * aby), pz - (az + t * abz));
}

/**
 * Versi ternormalisasi frame kamera dari `distPointToDistalPad3D` dengan koreksi aspect ratio dan bobot z.
 * @param {{x:number,y:number,z?:number}} p
 * @param {{x:number,y:number,z?:number}} tip
 * @param {{x:number,y:number,z?:number}} dip
 * @param {number} aspect
 * @param {number} [zWeight=0.55]
 * @param {number} [padRatio=0.35]
 * @returns {number}
 */
export function distPointToDistalPad3DNorm(p, tip, dip, aspect, zWeight = 0.55, padRatio = 0.35) {
  const zScale = aspect * zWeight;
  const px = p.x * aspect, py = p.y, pz = (p.z ?? 0) * zScale;
  const ax = tip.x * aspect, ay = tip.y, az = (tip.z ?? 0) * zScale;
  const abx = (dip.x * aspect - ax) * padRatio;
  const aby = (dip.y - ay) * padRatio;
  const abz = ((dip.z ?? 0) * zScale - az) * padRatio;
  const ab2 = abx * abx + aby * aby + abz * abz;
  const t = ab2 > 1e-9
    ? Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / ab2))
    : 0;
  return Math.hypot(px - (ax + t * abx), py - (ay + t * aby), pz - (az + t * abz));
}

/**
 * Hitung cos sudut antara dua vektor 3D (aman terhadap vektor nol).
 * @param {{x:number,y:number,z:number}} a
 * @param {{x:number,y:number,z:number}} b
 * @returns {number}
 */
function safeCos3D(a, b) {
  const ma = Math.hypot(a.x, a.y, a.z);
  const mb = Math.hypot(b.x, b.y, b.z);
  if (ma < 1e-6 || mb < 1e-6) return 1;
  return Math.max(-1, Math.min(1, (a.x * b.x + a.y * b.y + a.z * b.z) / (ma * mb)));
}

/**
 * Kelengkungan (curl) jari 0..1 pada koordinat metrik `worldLandmarks`.
 * Tahan rotasi kamera dan dipakai untuk membedakan jari yang benar-benar menekuk dari jari tetangga.
 * @param {Array<{x:number,y:number,z?:number}>} wlm
 * @param {number} lane 0..3
 * @returns {number}
 */
export function fingerCurl3D(wlm, lane) {
  const [mcpIdx, pipIdx, dipIdx, tipIdx] = LANE_FINGER_CHAINS[lane];
  const w = wlm[LM.WRIST];
  const mcp = wlm[mcpIdx];
  const pip = wlm[pipIdx];
  const dip = wlm[dipIdx];
  const tip = wlm[tipIdx];
  const v0 = { x: mcp.x - w.x, y: mcp.y - w.y, z: (mcp.z ?? 0) - (w.z ?? 0) };
  const v1 = { x: pip.x - mcp.x, y: pip.y - mcp.y, z: (pip.z ?? 0) - (mcp.z ?? 0) };
  const v2 = { x: dip.x - pip.x, y: dip.y - pip.y, z: (dip.z ?? 0) - (pip.z ?? 0) };
  const v3 = { x: tip.x - dip.x, y: tip.y - dip.y, z: (tip.z ?? 0) - (dip.z ?? 0) };
  const bMcp = 1 - safeCos3D(v0, v1);
  const bPip = 1 - safeCos3D(v1, v2);
  const bDip = 1 - safeCos3D(v2, v3);
  return Math.max(0, Math.min(1, (0.35 * bMcp + 0.45 * bPip + 0.2 * bDip) / 1.2));
}

/**
 * Kelengkungan (curl) jari 0..1 pada koordinat frame gambar (fallback saat `worldLandmarks` tidak tersedia).
 * @param {Array<{x:number,y:number,z?:number}>} lm
 * @param {number} lane 0..3
 * @param {number} aspect
 * @param {number} [zWeight=0.55]
 * @returns {number}
 */
export function fingerCurl3DNorm(lm, lane, aspect, zWeight = 0.55) {
  const zScale = aspect * zWeight;
  const iso = (p) => ({ x: p.x * aspect, y: p.y, z: (p.z ?? 0) * zScale });
  const [mcpIdx, pipIdx, dipIdx, tipIdx] = LANE_FINGER_CHAINS[lane];
  const w = iso(lm[LM.WRIST]);
  const mcp = iso(lm[mcpIdx]);
  const pip = iso(lm[pipIdx]);
  const dip = iso(lm[dipIdx]);
  const tip = iso(lm[tipIdx]);
  const v0 = { x: mcp.x - w.x, y: mcp.y - w.y, z: mcp.z - w.z };
  const v1 = { x: pip.x - mcp.x, y: pip.y - mcp.y, z: pip.z - mcp.z };
  const v2 = { x: dip.x - pip.x, y: dip.y - pip.y, z: dip.z - pip.z };
  const v3 = { x: tip.x - dip.x, y: tip.y - dip.y, z: tip.z - dip.z };
  const bMcp = 1 - safeCos3D(v0, v1);
  const bPip = 1 - safeCos3D(v1, v2);
  const bDip = 1 - safeCos3D(v2, v3);
  return Math.max(0, Math.min(1, (0.35 * bMcp + 0.45 * bPip + 0.2 * bDip) / 1.2));
}
