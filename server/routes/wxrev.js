/** Get Wxrev — mengambil WXREV stasiun se-NTT dari webhook n8n. Tidak menyimpan ke database. */
const router = require('express').Router();
const requireAuth = require('../middleware/requireAuth');
const { getWxrev } = require('../services/wxrevService');
const { handleRouteError } = require('../utils/security');

// GET /api/wxrev
router.get('/', requireAuth, async (req, res) => {
  try {
    res.json({ status: 'ok', ...await getWxrev() });
  } catch (err) {
    if (err.upstream) return res.status(502).json({ status: 'error', error: err.message });
    handleRouteError(res, err, 'Gagal mengambil WXREV');
  }
});

module.exports = router;
