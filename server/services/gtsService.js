/**
 * Kirim buletin ke GTS lewat webhook n8n. URL dari tabel webhooks (Admin → Webhook Umum): nama memuat "GTS".
 * Bila nama juga memuat "TAF", "METAR", atau "AERODROME", webhook itu hanya dipakai untuk produk tersebut.
 * Balasan yang diharapkan: { "status": "success" | "error", "message": "..." }.
 */
const axios = require('axios');
const crypto = require('crypto');
const pool = require('../db');

const TIMEOUT_MS = 60000;
const PRODUCT_WORD = { taf: /\btaf\b/i, metar: /\bmetar\b/i, aerodrome: /aerodrome/i };
const inflight = new Set();

async function getWebhookUrl(produk) {
  const { rows } = await pool.query("SELECT name, url FROM webhooks WHERE name ILIKE '%gts%' AND status = 'active' ORDER BY id");
  const own = rows.find((r) => PRODUCT_WORD[produk].test(r.name));
  const general = rows.find((r) => !Object.values(PRODUCT_WORD).some((re) => re.test(r.name)));
  return (own || general)?.url || null;
}

function mapStatus(value) {
  const v = String(value ?? '').trim().toLowerCase();
  if (['success', 'sukses', 'ok', 'terkirim'].includes(v)) return 'success';
  if (['error', 'gagal', 'failed', 'fail'].includes(v)) return 'error';
  return null;
}

function parseBody(data) {
  let body = data;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { return {}; } }
  if (Array.isArray(body)) body = body[0];
  return body && typeof body === 'object' ? body : {};
}

const messageOf = (body) => String([body.message, body.pesan, body.error, body.error?.message].find((v) => v && typeof v === 'string') || '').slice(0, 300);

/** Kirim payload; hasil: { status: 'success' | 'error' | 'unknown', message }. 'unknown' = belum pasti, jangan dianggap terkirim. */
async function postToWebhook(url, payload, { successText = 'Buletin diterima GTS.', readReply } = {}) {
  try {
    const res = await axios.post(url, payload, { timeout: TIMEOUT_MS });
    const body = parseBody(res.data);
    const status = mapStatus(body.status) || readReply?.(body);
    if (status) return { status, message: messageOf(body) || (status === 'success' ? successText : 'n8n melaporkan gagal.') };
    return { status: 'unknown', message: 'n8n membalas tanpa status success atau error.' };
  } catch (err) {
    const code = err.response?.status;
    if (!err.response && ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ERR_INVALID_URL'].includes(err.code)) {
      return { status: 'error', message: `Webhook n8n tidak terjangkau (${err.code}).` };
    }
    if (!err.response || [502, 503, 504, 522, 524].includes(code)) {
      return { status: 'unknown', message: code ? `n8n tidak menjawab (HTTP ${code}).` : 'n8n tidak menjawab dalam 60 detik.' };
    }
    return { status: 'error', message: messageOf(parseBody(err.response.data)) || `n8n menolak permintaan (HTTP ${code}).` };
  }
}

/** Pengiriman terakhir teks yang sama (details[key]), dari audit log. Yang jelas gagal tidak dihitung. */
async function lastSend(action, value, key = 'buletin') {
  const { rows } = await pool.query(
    `SELECT a.created_at, a.details->>'status' AS status, COALESCE(u.display_name, a.username) AS name
       FROM audit_logs a LEFT JOIN admin_users u ON u.id = a.user_id
      WHERE a.action = $1 AND a.details->>$3 = $2 AND a.details->>'status' <> 'error'
      ORDER BY a.created_at DESC LIMIT 1`,
    [action, value, key]
  );
  return rows[0] ? { at: rows[0].created_at, status: rows[0].status, name: rows[0].name } : null;
}

function httpError(statusCode, message, extra) {
  return Object.assign(new Error(message), { statusCode, extra });
}

/**
 * @param {object} req
 * @param {object} o { action, produk, jenis, icao, buletin, detail, force }
 */
async function sendBulletin(req, { action, produk, jenis, icao, buletin, detail = {}, force }) {
  const auditLog = require('../utils/auditLog');
  const [heading, ...body] = buletin.split('\n');
  const [ttaaii, , waktu, bbb = ''] = heading.trim().split(/\s+/);
  if (inflight.has(buletin)) throw httpError(409, 'Buletin ini sedang dikirim. Tunggu hasilnya.');
  inflight.add(buletin);
  try {
    const url = await getWebhookUrl(produk);
    if (!url) {
      throw httpError(409, 'Webhook GTS belum diatur. Minta superadmin menambahkannya di Admin → Webhook Umum dengan nama yang memuat "GTS".');
    }
    if (!force) {
      const last = await lastSend(action, buletin);
      if (last) throw httpError(409, 'Buletin yang sama sudah pernah dikirim.', { code: 'SUDAH_DIKIRIM', last });
    }
    const pengirim = req.user.display_name || req.user.username;
    const result = await postToWebhook(url, {
      send_id: crypto.randomUUID(), produk, jenis, icao, heading, ttaaii, waktu, bbb,
      sandi: body.join('\n'), buletin, pengirim, dikirim_pada: new Date().toISOString(),
    });
    await auditLog(req, action, { ...detail, jenis, icao, buletin, status: result.status, pesan: result.message });
    return { ...result, buletin, sentAt: new Date().toISOString() };
  } finally {
    inflight.delete(buletin);
  }
}

/** Jawab error sendBulletin (dengan code & info pengiriman terakhir bila ada). true = sudah dijawab. */
function respondGtsError(res, err) {
  if (!err.statusCode) return false;
  res.status(err.statusCode).json({ status: 'error', error: err.message, ...(err.extra || {}) });
  return true;
}

module.exports = { sendBulletin, respondGtsError, httpError, postToWebhook, lastSend };
