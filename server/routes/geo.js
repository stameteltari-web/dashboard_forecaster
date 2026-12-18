// GET /api/geo/:layer — GeoJSON batas wilayah NTT (kab/kota, kecamatan) untuk peta interaktif & infografis.
// Hanya baca; nama layer di-whitelist (utils/geoData.js).
const router = require('express').Router();
const requireAuth = require('../middleware/requireAuth');
const { LAYERS, isLayer, readLayerText } = require('../utils/geoData');
const { handleRouteError } = require('../utils/security');

router.get('/', requireAuth, (req, res) => {
  res.json({ layers: Object.keys(LAYERS), source: 'BPS (HDX COD-AB Indonesia), CC BY-IGO' });
});

router.get('/:layer', requireAuth, (req, res) => {
  try {
    const name = String(req.params.layer || '');
    if (!isLayer(name)) return res.status(404).json({ status: 'error', error: 'Layer peta tidak dikenal' });
    res.set('Cache-Control', 'private, max-age=86400');
    res.type('application/geo+json').send(readLayerText(name));
  } catch (err) {
    handleRouteError(res, err, 'Gagal membaca data peta');
  }
});

module.exports = router;
