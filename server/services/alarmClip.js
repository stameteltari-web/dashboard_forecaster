/**
 * Bunyi alarm unggahan, satu berkas per akun: uploads/alarm/<userId>.wav.
 * Client sudah memotong dan mengecilkannya (client/src/utils/alarmClip.js), jadi yang diterima hanya
 * WAV PCM 16-bit mono 22.050 Hz, maks. 10 detik (± 430 KB).
 */
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'uploads', 'alarm');
const RATE = 22050;
const HEADER = 44;
const MAX_BYTES = HEADER + RATE * 2 * 10;
const MIN_BYTES = HEADER + RATE; // 0,5 detik
const MIN_PEAK = 300; // dari 32.767; di bawahnya praktis tidak terdengar

const clipPath = (userId) => path.join(DIR, `${Number(userId)}.wav`);

function invalid(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

function assertClip(buf) {
  const ok = Buffer.isBuffer(buf) && buf.length > HEADER
    && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 16) === 'WAVEfmt '
    && buf.readUInt32LE(16) === 16 && buf.readUInt16LE(20) === 1 && buf.readUInt16LE(22) === 1
    && buf.readUInt32LE(24) === RATE && buf.readUInt16LE(34) === 16
    && buf.toString('latin1', 36, 40) === 'data' && buf.readUInt32LE(40) === buf.length - HEADER
    && buf.length % 2 === 0;
  if (!ok) throw invalid('Format bunyi alarm tidak sesuai.');
  if (buf.length < MIN_BYTES || buf.length > MAX_BYTES) throw invalid('Panjang bunyi alarm harus 0,5 sampai 10 detik.');
  for (let i = HEADER; i < buf.length; i += 2) if (Math.abs(buf.readInt16LE(i)) >= MIN_PEAK) return;
  throw invalid('File ini tidak berisi suara yang terdengar.');
}

async function saveClip(userId, buf) {
  assertClip(buf);
  await fs.promises.mkdir(DIR, { recursive: true });
  // Tulis lalu ganti nama, supaya berkas lama tidak rusak bila penyimpanan terputus.
  const tmp = `${clipPath(userId)}.tmp`;
  await fs.promises.writeFile(tmp, buf);
  await fs.promises.rename(tmp, clipPath(userId));
}

/** Penanda versi berkas untuk cache browser; null bila akun belum punya. */
async function clipVersion(userId) {
  try { return Math.round((await fs.promises.stat(clipPath(userId))).mtimeMs); } catch { return null; }
}

const deleteClip = (userId) => fs.promises.rm(clipPath(userId), { force: true })
  .catch((err) => console.warn('[alarm] hapus bunyi gagal:', err.message));

module.exports = { MAX_BYTES, clipPath, saveClip, clipVersion, deleteClip };
