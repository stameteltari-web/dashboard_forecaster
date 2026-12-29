// Alarm jam produk. Lihat services/alarmService.js.
const express = require('express');
const router = express.Router();
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const auditLog = require('../utils/auditLog');
const { handleRouteError } = require('../utils/security');
const { getAlarmSound, saveAlarmSound, getAlarms, getAlarmSettings, saveAlarmSettings } = require('../services/alarmService');
const { MAX_BYTES, clipPath, saveClip, clipVersion } = require('../services/alarmClip');

// GET /api/alarms — alarm yang sedang atau segera berbunyi. serverNow untuk komputer yang jamnya meleset.
router.get('/', requireAuth, async (req, res) => {
  try {
    const items = await getAlarms();
    res.json({ status: 'success', serverNow: new Date().toISOString(), items });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memuat alarm produk');
  }
});

// GET/PUT /api/alarms/sound — bunyi alarm milik akun yang login
router.get('/sound', requireAuth, async (req, res) => {
  try {
    res.json({ status: 'success', ...(await getAlarmSound(req.user.id)) });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memuat bunyi alarm');
  }
});

router.put('/sound', requireAuth, async (req, res) => {
  try {
    res.json({ status: 'success', ...(await saveAlarmSound(req.user.id, req.body)) });
  } catch (err) {
    handleRouteError(res, err, 'Gagal menyimpan bunyi alarm');
  }
});

// GET/PUT /api/alarms/sound/file — bunyi unggahan milik akun yang login (WAV kecil dari alarmClip.js di client)
router.get('/sound/file', requireAuth, async (req, res) => {
  if (!(await clipVersion(req.user.id))) return res.status(404).json({ status: 'error', error: 'Belum ada bunyi unggahan' });
  res.set({ 'Content-Type': 'audio/wav', 'Cache-Control': 'private, max-age=31536000' }); // URL memuat ?v=
  return res.sendFile(clipPath(req.user.id), { cacheControl: false });
});

router.put('/sound/file', requireAuth, express.raw({ type: 'audio/wav', limit: MAX_BYTES }), async (req, res) => {
  try {
    await saveClip(req.user.id, req.body);
    res.json({ status: 'success', clip: await clipVersion(req.user.id) });
  } catch (err) {
    handleRouteError(res, err, 'Gagal menyimpan bunyi alarm');
  }
});

router.get('/settings', requireAuth, requireRole('admin'), (req, res) => {
  res.json({ status: 'success', settings: getAlarmSettings() });
});

router.put('/settings', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const settings = saveAlarmSettings(req.body);
    await auditLog(req, 'dashboard.alarm.update', settings);
    res.json({ status: 'success', settings });
  } catch (err) {
    handleRouteError(res, err, 'Gagal menyimpan pengaturan alarm');
  }
});

router.use((err, req, res, next) => {
  if (err.type !== 'entity.too.large') return next(err);
  return res.status(413).json({ status: 'error', error: 'File bunyi alarm terlalu besar.' });
});

module.exports = router;
