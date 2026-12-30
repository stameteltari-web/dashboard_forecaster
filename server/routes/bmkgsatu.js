/**
 * Menu BMKGSatu: template isian Sinoptik per akun dan userscript penghubung (userscripts/bmkgsatu.user.js).
 * Portal tidak pernah menyimpan akun atau token BMKGSatu.
 */
const fs = require('fs');
const path = require('path');
const router = require('express').Router();
const requireAuth = require('../middleware/requireAuth');
const auditLog = require('../utils/auditLog');
const { handleRouteError } = require('../utils/security');
const { listTemplates, saveTemplate, deleteTemplate } = require('../services/bmkgsatuTemplates');

const SCRIPT = path.join(__dirname, '..', 'userscripts', 'bmkgsatu.user.js');
const readScript = () => fs.readFileSync(SCRIPT, 'utf8');
const scriptVersion = () => readScript().match(/@version\s+(\S+)/)[1];

// GET /api/bmkgsatu/skrip/:skema/bmkgsatu.user.js — publik (Tampermonkey memeriksa pembaruan tanpa login); tanpa data rahasia.
// Alamat portal yang dipercaya skrip diambil dari Host permintaan, bukan dari parameter, supaya tautan buatan orang lain
// tidak bisa memasang skrip yang mempercayai situs lain.
router.get('/skrip/:skema(http|https)/bmkgsatu.user.js', (req, res) => {
  const host = String(req.headers.host || '').toLowerCase();
  if (!/^[a-z0-9.-]+(:\d{1,5})?$/.test(host)) return res.status(400).json({ error: 'Alamat portal tidak valid.' });
  const portal = `${req.params.skema}://${host}`;
  res.set({ 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
  return res.send(readScript().replaceAll('__PORTAL__', portal).replaceAll('__SKEMA__', req.params.skema));
});

router.get('/templates', requireAuth, async (req, res) => {
  try {
    res.json({ ...await listTemplates(req.user), scriptVersion: scriptVersion() });
  } catch (err) {
    handleRouteError(res, err);
  }
});

router.post('/templates', requireAuth, async (req, res) => {
  try {
    const item = await saveTemplate(req.user, req.body);
    auditLog(req, 'bmkgsatu.template_save', { id: item.id, nama: item.name, bersama: item.shared });
    res.json({ item });
  } catch (err) {
    handleRouteError(res, err);
  }
});

router.delete('/templates/:id', requireAuth, async (req, res) => {
  try {
    const item = await deleteTemplate(req.user, req.params.id);
    auditLog(req, 'bmkgsatu.template_delete', { id: item.id, nama: item.name, bersama: item.shared });
    res.json({ status: 'OK' });
  } catch (err) {
    handleRouteError(res, err);
  }
});

module.exports = router;
