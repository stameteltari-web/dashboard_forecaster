// Pembaruan langsung dashboard & form (Server-Sent Events). Lihat services/realtimeHub.js.
const router = require('express').Router();
const requireAuth = require('../middleware/requireAuth');
const hub = require('../services/realtimeHub');
const { CID } = require('../utils/realtimeEvents');

const FORMS = new Set(['harian', 'mingguan', 'bandara', 'aerodrome', 'flight', 'lewotobi', 'siaran-pers', 'taf']);

// GET /api/realtime/stream?cid=
router.get('/stream', requireAuth, (req, res) => {
  const cid = String(req.query.cid || '');
  if (!CID.test(cid)) return res.status(400).json({ status: 'error', error: 'cid tidak valid' });
  res.set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no', // nginx: kirim langsung, jangan ditampung
  });
  res.flushHeaders();
  const remove = hub.addStream(res, cid);
  // Koneksi tidak boleh hidup lebih lama daripada sesi login.
  const ttl = req.user?.exp ? req.user.exp * 1000 - Date.now() : 0;
  const expire = ttl > 0 ? setTimeout(() => res.end(), ttl) : null;
  res.on('close', () => { clearTimeout(expire); remove(); });
  return undefined;
});

// POST /api/realtime/editing — { cid, form, kunci, label } atau { cid, form: null } saat selesai
router.post('/editing', requireAuth, (req, res) => {
  const { cid, form, kunci, label } = req.body || {};
  if (!CID.test(String(cid || ''))) return res.status(400).json({ status: 'error', error: 'cid tidak valid' });
  if (form && (!FORMS.has(form) || typeof kunci !== 'string' || !kunci)) {
    return res.status(400).json({ status: 'error', error: 'Form tidak dikenal' });
  }
  const user = { id: req.user.id, name: req.user.display_name || req.user.username || 'Pengguna' };
  hub.setEditing(cid, user, form ? { form, kunci: kunci.slice(0, 40), label: String(label || '').slice(0, 80) } : null);
  return res.json({ status: 'success' });
});

module.exports = router;
