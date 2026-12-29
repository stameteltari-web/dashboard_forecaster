// Bunyi alarm dibuat langsung (tanpa berkas audio) dan diputar berulang oleh browser,
// sehingga tetap berbunyi walau tab tidak sedang dibuka.
// Id bunyi dan batas volume harus sama dengan server/services/alarmService.js.

const beep = (freq, seconds) => ({ seconds, wave: (t) => Math.sin(2 * Math.PI * freq * t) });
/** Denting: nada dengan gema yang meluruh. */
const bell = (freq, seconds) => ({
  seconds,
  wave: (t) => Math.exp(-3.2 * t) * (0.7 * Math.sin(2 * Math.PI * freq * t) + 0.3 * Math.sin(2 * Math.PI * freq * 2.76 * t)),
});
/** Sirene: nada naik lalu turun antara low dan high. */
const sweep = (low, high, seconds) => ({
  seconds,
  wave: (t) => {
    const mid = (low + high) / 2;
    const depth = (high - low) / 2;
    return Math.sin(2 * Math.PI * mid * t - ((depth * seconds) * Math.sin((2 * Math.PI * t) / seconds)));
  },
});

export const ALARM_SOUNDS = [
  { id: 'standar', label: 'Standar', note: 'Dua nada bergantian', loop: 3, notes: [[0, beep(880, 0.18)], [0.25, beep(1175, 0.18)], [0.5, beep(880, 0.18)], [0.75, beep(1175, 0.18)]] },
  { id: 'digital', label: 'Jam digital', note: 'Empat bip pendek', loop: 2, notes: [0, 0.12, 0.24, 0.36].map((at) => [at, beep(2050, 0.07)]) },
  { id: 'bel', label: 'Bel', note: 'Ding-dong', loop: 4, notes: [[0, bell(784, 1.2)], [0.7, bell(622, 1.6)]] },
  { id: 'lembut', label: 'Lembut', note: 'Tiga denting pelan', loop: 5, notes: [[0, bell(523, 1.5)], [0.4, bell(659, 1.5)], [0.8, bell(784, 1.8)]] },
  { id: 'sirene', label: 'Sirene', note: 'Paling mencolok', loop: 3, notes: [[0, sweep(600, 1300, 1)], [1, sweep(600, 1300, 1)]] },
];
export const CUSTOM_ID = 'sendiri'; // file unggahan akun (alarmClip.js)
export const VOLUME_MIN = 30; // tidak bisa nol: untuk mendiamkan alarm ada tombol Mute
export const DEFAULT_SOUND = { bunyi: 'standar', volume: 60 };

export function normalizeSound(value) {
  const volume = Math.round(Number(value?.volume));
  return {
    bunyi: value?.bunyi === CUSTOM_ID || ALARM_SOUNDS.some((s) => s.id === value?.bunyi) ? value.bunyi : DEFAULT_SOUND.bunyi,
    volume: volume >= VOLUME_MIN && volume <= 100 ? volume : DEFAULT_SOUND.volume,
    ...(value?.nama ? { nama: value.nama } : {}),
    ...(value?.clip ? { clip: value.clip } : {}), // versi berkas unggahan di server
  };
}

let ctx = null;
let source = null;
let ringing = false;
let current = DEFAULT_SOUND;
let customClip = null; // AudioBuffer bunyi unggahan

function getContext() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (AudioCtx) ctx ||= new AudioCtx();
  return ctx;
}

function drawNotes(audio, sound) {
  const rate = audio.sampleRate;
  const buffer = audio.createBuffer(1, rate * sound.loop, rate);
  const data = buffer.getChannelData(0);
  sound.notes.forEach(([at, { seconds, wave }]) => {
    const n = Math.floor(seconds * rate);
    const offset = Math.floor(at * rate);
    for (let i = 0; i < n && offset + i < data.length; i += 1) {
      const edge = Math.min(1, i / (0.01 * rate), (n - i) / (0.03 * rate)); // tanpa bunyi "klik"
      data[offset + i] += edge * wave(i / rate);
    }
  });
  return buffer;
}

/** Klip unggahan + jeda 0,5 detik, minimal 2 detik per putaran. */
function drawClip(audio, clip) {
  const buffer = audio.createBuffer(1, Math.ceil(Math.max(2, clip.duration + 0.5) * clip.sampleRate), clip.sampleRate);
  buffer.getChannelData(0).set(clip.getChannelData(0));
  return buffer;
}

function buildBuffer(audio, { bunyi, volume }, clip) {
  // Klip yang belum atau gagal dimuat diganti bunyi Standar: alarm tidak boleh diam.
  const buffer = bunyi === CUSTOM_ID && clip
    ? drawClip(audio, clip)
    : drawNotes(audio, ALARM_SOUNDS.find((s) => s.id === bunyi) || ALARM_SOUNDS[0]);
  const data = buffer.getChannelData(0);
  // Semua bunyi disamakan puncaknya, lalu volume dikuadratkan agar perubahannya terdengar merata.
  const peak = data.reduce((max, x) => Math.max(max, Math.abs(x)), 0) || 1;
  const gain = (volume / 100) ** 2 / peak;
  for (let i = 0; i < data.length; i += 1) data[i] *= gain;
  return buffer;
}

function stopSource() {
  if (!source) return;
  source.onended = null;
  source.stop();
  source.disconnect();
  source = null;
}

function play(sound, loop, clip = customClip) {
  stopSource();
  source = ctx.createBufferSource();
  source.buffer = buildBuffer(ctx, sound, clip);
  source.loop = loop;
  source.connect(ctx.destination);
  source.start();
}

/** Ganti bunyi yang dipakai (clip: AudioBuffer unggahan). Alarm yang sedang berbunyi langsung ikut berganti. */
export function setAlarmSound(sound, clip) {
  current = normalizeSound(sound);
  if (clip !== undefined) customClip = clip;
  if (ringing) play(current, true);
}

/** Perdengarkan satu putaran. Alarm yang sedang berbunyi dijeda selama itu. */
export function previewAlarmSound(sound, clip) {
  if (!getContext()) return;
  ctx.resume().catch(() => {});
  play(normalizeSound(sound), false, clip);
  source.onended = stopPreview;
}

export function stopPreview() {
  if (!ctx || source?.loop) return;
  stopSource();
  if (ringing) play(current, true);
}

/** Mulai berbunyi. onState(true/false): apakah browser mengizinkan suara. Mengembalikan fungsi untuk berhenti. */
export function startAlarmSound(onState) {
  if (!getContext()) { onState(false); return () => {}; }
  const report = () => onState(ctx.state === 'running');
  // Setelah halaman dimuat ulang, browser menahan suara sampai pengguna mengeklik atau menekan tombol.
  const resume = () => { ctx.resume().then(report).catch(() => {}); };
  ringing = true;
  play(current, true);
  ctx.addEventListener('statechange', report);
  const events = ['pointerdown', 'keydown'];
  events.forEach((e) => window.addEventListener(e, resume, true));
  resume();
  // Bila ditahan, resume() tidak pernah selesai; tunggu sebentar agar pesannya tidak berkedip saat suara diizinkan.
  const check = setTimeout(report, 800);
  return () => {
    clearTimeout(check);
    events.forEach((e) => window.removeEventListener(e, resume, true));
    ctx.removeEventListener('statechange', report);
    ringing = false;
    stopSource();
    ctx.suspend().catch(() => {});
  };
}
