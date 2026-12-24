/** Get Wxrev — mengambil WXREV stasiun se-NTT dari webhook n8n. Tidak menyimpan ke database. */
const axios = require('axios');
const router = require('express').Router();
const requireAuth = require('../middleware/requireAuth');
const { handleRouteError } = require('../utils/security');
const { extractOutput, parseWxrev, dayStatus } = require('../utils/wxrev');

const WEBHOOK_URL = process.env.N8N_WXREV_WEBHOOK_URL || 'https://n8n.projecteltari.shop/webhook/WXREV-NTT';
const MIN_GAP = 30000; // permintaan dalam jeda ini memakai hasil terakhir, untuk semua pengguna
// Setelah lengkap, hasil dipakai sampai 00.00 WITA (di memori: restart server = ambil sekali lagi).
const cache = { at: 0, data: null, promise: null };

async function fetchWxrev() {
  let body;
  try {
    ({ data: body } = await axios.post(WEBHOOK_URL, {}, { timeout: 60000, maxContentLength: 200000 }));
  } catch (err) {
    console.error('[wxrev]', err.message);
    const why = err.response ? `n8n membalas HTTP ${err.response.status}` : err.code === 'ECONNABORTED' ? 'n8n tidak membalas dalam 60 detik' : 'n8n tidak terjangkau';
    throw Object.assign(new Error(`Gagal mengambil WXREV: ${why}.`), { upstream: true });
  }
  const text = extractOutput(body);
  const parsed = text && parseWxrev(text);
  if (!parsed || !parsed.title) throw Object.assign(new Error('Balasan n8n tidak berisi WXREV.'), { upstream: true });
  return parsed;
}

// GET /api/wxrev
router.get('/', requireAuth, async (req, res) => {
  try {
    const reusable = cache.data && (Date.now() - cache.at < MIN_GAP || dayStatus(cache.data, Date.now()).complete);
    if (!reusable) {
      cache.promise ||= fetchWxrev()
        .then((data) => { cache.data = data; cache.at = Date.now(); })
        .finally(() => { cache.promise = null; });
      await cache.promise;
    }
    res.json({ status: 'ok', ...cache.data, ...dayStatus(cache.data, Date.now()), fetchedAt: new Date(cache.at).toISOString() });
  } catch (err) {
    if (err.upstream) return res.status(502).json({ status: 'error', error: err.message });
    handleRouteError(res, err, 'Gagal mengambil WXREV');
  }
});

module.exports = router;
