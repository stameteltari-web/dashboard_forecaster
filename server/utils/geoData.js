// Data batas wilayah NTT (GeoJSON, sumber BPS via HDX COD-AB) di server/data/geo/.
// Dibaca sekali lalu disimpan di memori. Hanya nama layer di LAYERS yang boleh dibaca (tanpa path dari user).
const fs = require('fs');
const path = require('path');

const GEO_DIR = path.join(__dirname, '..', 'data', 'geo');
const LAYERS = {
  ntt_kabkota: 'ntt_kabkota.geojson',
  ntt_kecamatan: 'ntt_kecamatan.geojson',
};

const cache = new Map();

function isLayer(name) {
  return Object.prototype.hasOwnProperty.call(LAYERS, name);
}

/** Teks mentah GeoJSON (untuk dikirim apa adanya). */
function readLayerText(name) {
  if (!isLayer(name)) return null;
  if (!cache.has(name)) {
    const text = fs.readFileSync(path.join(GEO_DIR, LAYERS[name]), 'utf-8');
    cache.set(name, { text, json: JSON.parse(text) });
  }
  return cache.get(name).text;
}

/** GeoJSON ter-parse (jangan diubah; salin bila perlu). */
function loadLayer(name) {
  if (readLayerText(name) == null) return null;
  return cache.get(name).json;
}

// Ejaan BPS yang berbeda dari daftar form setelah dinormalkan (huruf kecil, tanpa spasi/tanda baca).
const ALIASES = { buyasari: 'buyasuri' };

/** 'Ile Bura' / 'Ilebura' / 'Kec. Ile-Bura' → 'ilebura'. */
function normalizeName(s) {
  const k = String(s || '').toLowerCase().replace(/^(kec\.|kecamatan|kab\.|kabupaten|kota)\s*/, '').replace(/[^a-z]/g, '');
  return ALIASES[k] || k;
}

function eachCoord(geometry, fn) {
  if (!geometry) return;
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.type === 'MultiPolygon' ? geometry.coordinates : [];
  polys.forEach((poly) => poly.forEach((ring) => ring.forEach((c) => fn(c[0], c[1]))));
}

/** [minLon, minLat, maxLon, maxLat] */
function featureBbox(feature) {
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  eachCoord(feature.geometry, (x, y) => {
    b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
  });
  return b;
}

function bboxIntersects(a, b) {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
}

module.exports = {
  LAYERS,
  isLayer,
  readLayerText,
  loadLayer,
  normalizeName,
  featureBbox,
  bboxIntersects,
};
