/**
 * @file Utilitas geometri landmark tangan dan indeks titik MediaPipe yang dipakai.
 * PIC: Anggota 1.
 */

/** Indeks landmark MediaPipe Hand (21 titik). */
export const LM = Object.freeze({
  WRIST: 0,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_PIP: 6,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_PIP: 10,
  MIDDLE_TIP: 12,
  RING_PIP: 14,
  RING_TIP: 16,
  PINKY_PIP: 18,
  PINKY_TIP: 20,
});

/** Ujung jari untuk jalur 1..4 (indeks array 0..3). */
export const LANE_FINGER_TIPS = [LM.INDEX_TIP, LM.MIDDLE_TIP, LM.RING_TIP, LM.PINKY_TIP];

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
