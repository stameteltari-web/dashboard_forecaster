// Bunyi alarm unggahan: file apa pun yang bisa dibaca browser dijadikan WAV mono pendek sebelum dikirim.
// Batas yang sama diperiksa ulang di server/services/alarmClip.js.
const RATE = 22050;
export const CLIP_MAX_SECONDS = 10;
export const CLIP_MAX_MB = 5;
const CLIP_MIN_SECONDS = 0.5;

function toWav(samples) {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, samples.length * 2, true);
  samples.forEach((x, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
  return new Blob([view], { type: 'audio/wav' });
}

/** WAV dari server atau file apa pun → AudioBuffer mono 22.050 Hz. */
export function decodeClip(arrayBuffer) {
  return new OfflineAudioContext(1, 1, RATE).decodeAudioData(arrayBuffer);
}

/** File pilihan pengguna → { blob, clip, nama, dipotong }. Melempar pesan yang bisa ditampilkan. */
export async function prepareClip(file) {
  if (file.size > CLIP_MAX_MB * 1024 * 1024) throw new Error(`File terlalu besar. Maksimal ${CLIP_MAX_MB} MB.`);
  let audio;
  try {
    audio = await decodeClip(await file.arrayBuffer());
  } catch {
    throw new Error('File ini tidak bisa dibaca sebagai suara. Pakai MP3, WAV, OGG, atau M4A.');
  }
  if (audio.duration < CLIP_MIN_SECONDS) throw new Error('Suaranya terlalu pendek. Minimal 0,5 detik.');
  const seconds = Math.min(audio.duration, CLIP_MAX_SECONDS);
  const offline = new OfflineAudioContext(1, Math.floor(seconds * RATE), RATE);
  const source = offline.createBufferSource();
  source.buffer = audio;
  source.connect(offline.destination);
  source.start();
  const clip = await offline.startRendering();
  const samples = clip.getChannelData(0);
  const peak = samples.reduce((max, x) => Math.max(max, Math.abs(x)), 0);
  if (peak < 0.01) throw new Error(`Tidak ada suara yang terdengar di ${CLIP_MAX_SECONDS} detik pertama file ini.`);
  const fade = Math.floor(0.05 * RATE); // potongan tidak berakhir mendadak
  for (let i = 0; i < samples.length; i += 1) samples[i] *= Math.min(1, (samples.length - i) / fade) / Math.max(1, peak);
  return { blob: toWav(samples), clip, nama: file.name.slice(0, 60), dipotong: audio.duration > CLIP_MAX_SECONDS + 0.05 };
}
