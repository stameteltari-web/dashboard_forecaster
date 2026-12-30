/**
 * Kirim teks Met Report ke WhatsApp lewat webhook n8n. URL dari Admin → Webhook Umum (nama memuat "OBSERVER");
 * bila belum ada, dipakai env N8N_WA_OBSERVER_WEBHOOK_URL atau bawaan di bawah.
 * Balasan yang dikenali: { "status": "success" | "error", "message": "..." } atau balasan Evolution API apa adanya.
 */
const crypto = require('crypto');
const pool = require('../db');
const { postToWebhook, lastSend, httpError } = require('./gtsService');
const auditLog = require('../utils/auditLog');

const DEFAULT_URL = process.env.N8N_WA_OBSERVER_WEBHOOK_URL || 'https://n8n.projecteltari.shop/webhook/wa-observer';
const ACTION = 'met_report.wa_send';
const MAX_LEN = 2000;
const inflight = new Set();

async function getWebhookUrl() {
  const { rows } = await pool.query("SELECT url, status FROM webhooks WHERE name ILIKE '%observer%' ORDER BY id");
  if (!rows.length) return DEFAULT_URL;
  const active = rows.find((r) => r.status === 'active');
  if (!active) throw httpError(409, 'Kirim Met Report ke WhatsApp sedang dinonaktifkan di Admin → Webhook Umum.');
  return active.url;
}

/** Balasan tanpa status success/error: Evolution API ({ key: { id }, status: 'PENDING' }) atau node n8n yang gagal ({ error }). */
function readReply(body) {
  const b = body.data && typeof body.data === 'object' ? body.data : body;
  if (b.error || b.success === false || String(b.status).toUpperCase() === 'ERROR') return 'error';
  if (b.key?.id || b.success === true) return 'success';
  return null;
}

/** @param {object} o { text, force } */
async function sendMetReport(req, { text, force }) {
  const value = typeof text === 'string' ? text.trim() : '';
  const head = /^\*?(MET REPORT|SPECIAL REPORT)\b/.exec(value);
  if (!head) throw httpError(400, 'Teks harus diawali MET REPORT atau SPECIAL REPORT.');
  if (value.length > MAX_LEN) throw httpError(400, `Teks terlalu panjang (maks. ${MAX_LEN} karakter).`);
  if (inflight.has(value)) throw httpError(409, 'Laporan ini sedang dikirim. Tunggu hasilnya.');
  inflight.add(value);
  try {
    const url = await getWebhookUrl();
    if (!force) {
      const last = await lastSend(ACTION, value, 'teks');
      if (last) throw httpError(409, 'Laporan yang sama sudah pernah dikirim.', { code: 'SUDAH_DIKIRIM', last });
    }
    const result = await postToWebhook(url, {
      send_id: crypto.randomUUID(),
      produk: 'met-report',
      jenis: head[1],
      text: value,
      pengirim: req.user.display_name || req.user.username,
      dikirim_pada: new Date().toISOString(),
    }, { successText: 'Met Report diteruskan ke WhatsApp.', readReply });
    await auditLog(req, ACTION, { jenis: head[1], teks: value, status: result.status, pesan: result.message });
    return { ...result, sentAt: new Date().toISOString() };
  } finally {
    inflight.delete(value);
  }
}

module.exports = { sendMetReport, DEFAULT_URL };
