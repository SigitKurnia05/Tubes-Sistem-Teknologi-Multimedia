/**
 * @file Suara sintetis cadangan, dipakai bila file BGM/SFX belum ada di assets/audio.
 * Dengan ini app tetap bisa diuji end-to-end sebelum aset final siap.
 * PIC: Anggota 3.
 */

/** Frekuensi nada per jalur (C5, E5, G5, B5). */
const LANE_FREQ = [523.25, 659.25, 783.99, 987.77];

/**
 * Render BGM sederhana: nada "piano" di setiap not beatmap + bass di tiap ketukan.
 * @param {number} sampleRate
 * @param {{time:number,lane:number}[]} notes Not dengan lane 0..3.
 * @returns {Promise<AudioBuffer>}
 */
export async function synthBgmBuffer(sampleRate, notes) {
  const lastTime = notes.length ? notes[notes.length - 1].time : 10;
  const duration = lastTime + 2;
  const off = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);

  /** Satu nada dengan envelope pluck (attack cepat, decay eksponensial). */
  const pluck = (time, freq, gain, len, type = "triangle") => {
    const osc = off.createOscillator();
    const env = off.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(gain, time + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, time + len);
    osc.connect(env).connect(off.destination);
    osc.start(time);
    osc.stop(time + len + 0.05);
  };

  for (const n of notes) pluck(n.time, LANE_FREQ[n.lane], 0.35, 0.6);
  // Bass setiap 0.5 detik agar Beat Pulse punya energi di pita 130–400 Hz.
  for (let t = 0; t < duration - 1; t += 0.5) pluck(t, 196, 0.25, 0.35, "sine");

  return off.startRendering();
}

/**
 * Buat SFX pendek langsung dari sampel.
 * @param {BaseAudioContext} ctx
 * @param {"hit"|"miss"} kind
 * @returns {AudioBuffer}
 */
export function synthSfxBuffer(ctx, kind) {
  const len = kind === "hit" ? 0.09 : 0.18;
  const freq = kind === "hit" ? 1400 : 150;
  const buffer = ctx.createBuffer(1, Math.ceil(len * ctx.sampleRate), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const t = i / ctx.sampleRate;
    const env = Math.exp(-t * (kind === "hit" ? 45 : 18));
    const wave = kind === "hit" ? Math.sin(2 * Math.PI * freq * t) : Math.sign(Math.sin(2 * Math.PI * freq * t));
    data[i] = wave * env * (kind === "hit" ? 0.5 : 0.25);
  }
  return buffer;
}
