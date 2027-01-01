/**
 * Pelacak pengiriman sosmed (in-memory) + token callback per pengiriman.
 *
 * - `tglId` di berkas ini = kunci record: tanggal (Harian/Mingguan/Bandara) atau id record (Lewotobi, Siaran Pers).
 * - Setiap kirim mendapat send_id unik `<type>.<tglId>.<ts36>.<acak>` dan token HMAC-SHA256(send_id)
 *   (kunci diturunkan dari JWT_SECRET). n8n mengirim balik keduanya ke /api/sosmed/publish-callback.
 *   Token tidak bisa ditebak dan hanya berlaku untuk produk + tanggal + pengiriman itu → tanpa tabel baru.
 * - Pengiriman "aktif" selama belum selesai dan belum lewat batas tunggu callback. Status 'Sending'
 *   yang tidak aktif (lewat batas / server restart) ditampilkan sebagai 'Belum Dikonfirmasi'.
 * Catatan: pelacak hanya berlaku untuk satu instance server (sama seperti jobQueue).
 */
const crypto = require('crypto');

const sends = new Map(); // key `${type}:${tglId}` → { sendId, startedAt, deadline, done }
const MAX_CALLBACK_AGE_MS = 24 * 60 * 60 * 1000;
const SEND_ID_RE = /^(?:(harian|mingguan|bandara)\.(\d{4}-\d{2}-\d{2})|(lewotobi|siaran-pers)\.(\d{1,10}))\.([0-9a-z]+)\.([0-9a-f]{8})$/;

const keyOf = (type, tglId) => `${type}:${String(tglId).slice(0, 10)}`;

function signingKey() {
  return crypto.createHash('sha256').update(`sosmed-callback|${process.env.JWT_SECRET || ''}`).digest();
}

function signSendId(sendId) {
  return crypto.createHmac('sha256', signingKey()).update(sendId).digest('hex');
}

function createSendId(type, tglId) {
  return `${type}.${String(tglId).slice(0, 10)}.${Date.now().toString(36)}.${crypto.randomBytes(4).toString('hex')}`;
}

/** Validasi send_id + token dari n8n. Hasil: { type, tglId, sentAt } atau { error }. */
function verifyCallback(sendId, token) {
  const m = SEND_ID_RE.exec(String(sendId || ''));
  if (!m) return { error: 'send_id tidak valid' };
  const expected = Buffer.from(signSendId(m[0]), 'hex');
  const given = Buffer.from(String(token || ''), 'hex');
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return { error: 'token tidak valid' };
  const sentAt = parseInt(m[5], 36);
  if (!Number.isFinite(sentAt) || Date.now() - sentAt > MAX_CALLBACK_AGE_MS) return { error: 'callback kedaluwarsa (> 24 jam)' };
  return { type: m[1] || m[3], tglId: m[2] || m[4], sentAt };
}

module.exports = {
  createSendId,
  signSendId,
  verifyCallback,
  start(type, tglId, { sendId = null, waitMs = 0 } = {}) {
    const now = Date.now();
    sends.set(keyOf(type, tglId), { sendId, startedAt: now, deadline: now + waitMs, done: false });
  },
  /** Tandai selesai; bila sendId diberikan, hanya bila cocok dengan pengiriman terakhir. */
  finish(type, tglId, sendId = null) {
    const entry = sends.get(keyOf(type, tglId));
    if (entry && (!sendId || entry.sendId === sendId)) entry.done = true;
  },
  /** Perpanjang batas tunggu (mis. setelah webhook menjawab tanpa status → tunggu callback). */
  extend(type, tglId, sendId, waitMs) {
    const entry = sends.get(keyOf(type, tglId));
    if (entry && entry.sendId === sendId) entry.deadline = Date.now() + waitMs;
  },
  current(type, tglId) {
    return sends.get(keyOf(type, tglId)) || null;
  },
  isActive(type, tglId) {
    const entry = sends.get(keyOf(type, tglId));
    return !!entry && !entry.done && Date.now() < entry.deadline;
  },
  /** Daftar kunci `${type}:${tglId}` yang sedang aktif dikirim (dipakai filter Arsip). */
  activeKeys() {
    const now = Date.now();
    return [...sends.entries()].filter(([, e]) => !e.done && now < e.deadline).map(([k]) => k);
  },
};
