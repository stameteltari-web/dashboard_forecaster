// Peta slide infografis Lewotobi: digambar ulang di server (SVG) dari state peta terbitan (input_json.map)
// agar fokus ke kecamatan terdampak dan labelnya terbaca di feed. Hanya geometri; warna level di template.
// Proyeksi = client/src/utils/geoProject.js (bujur · cos φ0, −lintang), sehingga posisi layer bawah & penanda sama.
const fs = require('fs');
const path = require('path');
const { loadLayer, normalizeName } = require('./geoData');
const { MAP_VOLCANO, DEFAULT_SETTINGS } = require('../config/lewotobi');

const COS0 = Math.cos((-8.6 * Math.PI) / 180);
const project = (lon, lat) => [lon * COS0, -lat];

const W = 960;
const PAD = { x: 90, top: 34, bottom: 74 }; // bawah lebih lebar: tempat legenda & skala
const MARGIN = 260; // area di luar viewBox yang tetap digambar (wadah peta bisa lebih tinggi/lebar dari viewBox)
const MIN_SPAN = 0.3; // rentang fokus minimum (satuan proyeksi, ± 33 km) agar wilayah sekitar tetap terlihat
const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'lewotobi');
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' };

let layerCache = null;

const polygonsOf = (g) => (!g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);

/** Fitur → cincin terproyeksi + bbox + titik label (centroid poligon terluas). */
function prepare(feature) {
  const rings = [];
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  let best = null;
  polygonsOf(feature.geometry).forEach((poly) => poly.forEach((ring, ri) => {
    const pts = ring.map((c) => project(c[0], c[1]));
    pts.forEach(([x, y]) => {
      box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y);
      box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
    });
    rings.push(pts);
    if (ri > 0) return;
    let a = 0; let cx = 0; let cy = 0;
    const [ox, oy] = pts[0]; // relatif titik pertama agar presisi terjaga
    for (let i = 0; i < pts.length - 1; i += 1) {
      const x0 = pts[i][0] - ox; const y0 = pts[i][1] - oy;
      const x1 = pts[i + 1][0] - ox; const y1 = pts[i + 1][1] - oy;
      const f = x0 * y1 - x1 * y0;
      a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f;
    }
    if (a && (!best || Math.abs(a) > best.area)) best = { area: Math.abs(a), pt: [ox + cx / (3 * a), oy + cy / (3 * a)] };
  }));
  return { rings, box, label: best ? best.pt : null };
}

function layers() {
  if (!layerCache) {
    layerCache = {
      kab: loadLayer('ntt_kabkota').features.map((f) => ({ name: f.properties.adm2_name, ...prepare(f) })),
      kec: loadLayer('ntt_kecamatan').features.map((f) => ({ name: f.properties.adm3_name, kab: f.properties.adm2_name, ...prepare(f) })),
    };
  }
  return layerCache;
}

/** Gambar di uploads/lewotobi → data URI ('' bila tidak ada). Hanya nama file di folder itu yang dibaca. */
function uploadDataUri(rel) {
  if (typeof rel !== 'string' || !rel.startsWith('/uploads/lewotobi/')) return '';
  const name = path.basename(rel);
  const mime = MIME[path.extname(name).toLowerCase()];
  const file = path.join(UPLOAD_DIR, name);
  if (!mime || !fs.existsSync(file)) return '';
  return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
}

function kabupatenSet() {
  let list = DEFAULT_SETTINGS.mapKecamatanKab;
  try {
    // Dimuat di sini (bukan di atas) untuk menghindari require melingkar dengan service konfigurasi.
    const s = require('../services/dashboardProductsService').getConfig().productSettings?.lewotobi || {};
    if (Array.isArray(s.kecamatanGroups) && s.kecamatanGroups.length) list = s.kecamatanGroups.map((g) => g.kabupaten);
  } catch { /* pakai bawaan */ }
  return new Set(list.map(normalizeName));
}

function pathFor(rings, toPx) {
  let d = '';
  rings.forEach((ring) => {
    let last = null;
    let part = '';
    ring.forEach((p) => {
      const q = toPx(p);
      if (last && Math.abs(q[0] - last[0]) < 0.8 && Math.abs(q[1] - last[1]) < 0.8) return;
      part += `${last ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
      last = q;
    });
    d += `${part}Z`;
  });
  return d;
}

/** Panah tebal (pangkal → ujung) sebagai titik poligon, satuan px. */
function arrowPoints([x1, y1], [x2, y2]) {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1e-9;
  const ux = (x2 - x1) / len; const uy = (y2 - y1) / len;
  const head = Math.min(len * 0.45, 46); const hw = 25; const sw = 9;
  const bx = x2 - ux * head; const by = y2 - uy * head;
  return [
    [x1 - uy * sw, y1 + ux * sw], [bx - uy * sw, by + ux * sw], [bx - uy * hw, by + ux * hw], [x2, y2],
    [bx + uy * hw, by - ux * hw], [bx + uy * sw, by - ux * sw], [x1 + uy * sw, y1 - ux * sw],
  ].map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
}

const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/** Tempatkan label tanpa bertumpuk: coba beberapa geseran, null bila tidak ada tempat. */
function placeLabel(text, [x, y], size, placed, offsets, H) {
  const hw = (text.length * size * 0.6) / 2 + 4;
  const hh = size * 0.62;
  for (const [dx, dy] of offsets) {
    const cx = x + dx * hw; const cy = y + dy * size;
    const box = [cx - hw, cy - hh, cx + hw, cy + hh];
    if (box[0] > 6 && box[2] < W - 6 && box[1] > 6 && box[3] < H - 6 && !placed.some((p) => hit(box, p))) {
      placed.push(box);
      return { text, x: Number(cx.toFixed(1)), y: Number(cy.toFixed(1)), size };
    }
  }
  return null;
}
const NEAR = [[0, 0], [0, -1.2], [0, 1.2], [-0.6, 0], [0.6, 0], [-0.6, -1.2], [0.6, 1.2], [-0.6, 1.2], [0.6, -1.2], [0, -2.4], [0, 2.4], [-1.2, 0], [1.2, 0], [1.1, 1.5], [1.1, -1.5], [-1.1, 1.5], [-1.1, -1.5], [1.3, 2.4], [-1.3, 2.4]];

/**
 * @param {{ kecamatan: string[], map: object|null, radarPath: string, height?: number }} input
 * @returns {{ ready, mode: 'svg'|'image'|'none', ... }}
 *   'svg'   = peta digambar ulang; 'image' = gambar komposisi terbitan (peta disembunyikan / terbitan lama).
 */
function buildLewotobiMap({ kecamatan = [], map = null, radarPath = '', height = 430 } = {}) {
  const H = height; // mendekati tinggi wadah di slide, agar ukuran label ≈ px sebenarnya
  if ((map && map.showMap === false) || (!map && radarPath)) {
    const image = uploadDataUri(radarPath);
    if (image) return { ready: true, mode: 'image', image };
  }
  const { kab, kec } = layers();
  const allowed = kabupatenSet();
  const wanted = new Map(kecamatan.map((k) => [normalizeName(k), k])); // label memakai ejaan form, bukan BPS
  const isSel = (k) => allowed.has(normalizeName(k.kab)) && wanted.has(normalizeName(k.name));
  const volcano = project(MAP_VOLCANO.lon, MAP_VOLCANO.lat);
  const state = map || {};
  const anns = Array.isArray(state.annotations) ? state.annotations : [];

  // Fokus = kecamatan terpilih + gunung + penanda forecaster.
  const f = [volcano[0], volcano[1], volcano[0], volcano[1]];
  const grow = (x0, y0, x1, y1) => {
    f[0] = Math.min(f[0], x0, x1); f[1] = Math.min(f[1], y0, y1);
    f[2] = Math.max(f[2], x0, x1); f[3] = Math.max(f[3], y0, y1);
  };
  const selected = kec.filter(isSel);
  selected.forEach((k) => grow(...k.box));
  anns.forEach((a) => grow(a.x1, a.y1, a.x2, a.y2));
  const s = Math.min((W - PAD.x * 2) / Math.max(f[2] - f[0], MIN_SPAN), (H - PAD.top - PAD.bottom) / Math.max(f[3] - f[1], MIN_SPAN));
  const cx = (f[0] + f[2]) / 2; const cy = (f[1] + f[3]) / 2;
  const toPx = ([x, y]) => [W / 2 + (x - cx) * s, (PAD.top + H - PAD.bottom) / 2 + (y - cy) * s];
  const visible = (it) => {
    const [x0, y0] = toPx([it.box[0], it.box[1]]); const [x1, y1] = toPx([it.box[2], it.box[3]]);
    return x1 > -MARGIN && x0 < W + MARGIN && y1 > -MARGIN && y0 < H + MARGIN;
  };

  const base = state.base && state.tampilan !== 'bawaan' ? uploadDataUri(state.basePath) : '';
  const [bx, by] = base ? toPx([state.base.x, state.base.y]) : [0, 0];

  const v = toPx(volcano);
  const placed = [[v[0] - 20, v[1] - 22, v[0] + 20, v[1] + 16]];
  // Sudut yang dipakai legenda (kiri bawah) dan mata angin (kanan atas).
  placed.push([0, H - 60, 640, H], [W - 210, H - 72, W, H], [W - 80, 0, W, 80]);
  anns.filter((a) => a.type === 'arrow').forEach((a) => {
    const p = toPx([a.x1, a.y1]); const q = toPx([a.x2, a.y2]);
    const n = Math.max(2, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 20));
    for (let i = 0; i <= n; i += 1) {
      const x = p[0] + ((q[0] - p[0]) * i) / n; const y = p[1] + ((q[1] - p[1]) * i) / n;
      placed.push([x - 14, y - 14, x + 14, y + 14]);
    }
  });
  const size = selected.length > 12 ? 15 : selected.length > 6 ? 18 : 22;
  const labels = selected.filter((k) => k.label).map((k) => {
    const text = wanted.get(normalizeName(k.name));
    return placeLabel(text, toPx(k.label), size, placed, NEAR, H) || placeLabel(text, toPx(k.label), 15, placed, NEAR, H);
  }).filter(Boolean);
  // Label gunung sesudah label kecamatan; tidak dipaksakan (▲ juga dijelaskan di legenda).
  const volcanoLabel = placeLabel('G. Lewotobi Laki-Laki', v, 17, placed, [[0, 1.8], [0, -2.2], [1.25, 0], [-1.25, 0], [0, 3], [-0.7, 1.8], [0.7, 1.8]], H);
  const nearLabels = kec.filter((k) => !isSel(k) && allowed.has(normalizeName(k.kab)) && k.label && visible(k))
    .map((k) => placeLabel(k.name, toPx(k.label), 14, placed, [[0, 0]], H)).filter(Boolean);

  // Skala: panjang batang ± 120 px.
  const kmPerPx = 111.32 / s;
  const km = [1, 2, 5, 10, 20, 50, 100].reduce((b, n) => (Math.abs(n - 120 * kmPerPx) < Math.abs(b - 120 * kmPerPx) ? n : b), 1);

  return {
    ready: true,
    mode: 'svg',
    w: W,
    h: H,
    margin: MARGIN,
    base: base ? { src: base, x: bx.toFixed(1), y: by.toFixed(1), w: (state.base.w * s).toFixed(1), opacity: state.base.opacity ?? 1 } : null,
    // Tanpa layer bawah, daratan penuh; dengan radar, mengikuti opacity pilihan forecaster.
    fill_opacity: base ? (state.fillOpacity ?? 1) : 1,
    sel_opacity: base ? Math.max(state.fillOpacity ?? 1, 0.35) : 0.85,
    kabupaten: kab.filter(visible).map((k) => pathFor(k.rings, toPx)),
    kecamatan: kec.filter((k) => visible(k) && !isSel(k)).map((k) => pathFor(k.rings, toPx)),
    selected: selected.map((k) => ({ name: wanted.get(normalizeName(k.name)), d: pathFor(k.rings, toPx) })),
    volcano: { x: v[0].toFixed(1), y: v[1].toFixed(1), label: volcanoLabel },
    labels,
    near_labels: nearLabels,
    arrows: anns.filter((a) => a.type === 'arrow').map((a) => ({ color: a.color, points: arrowPoints(toPx([a.x1, a.y1]), toPx([a.x2, a.y2])) })),
    rects: anns.filter((a) => a.type === 'rect').map((a) => {
      const p = toPx([Math.min(a.x1, a.x2), Math.min(a.y1, a.y2)]);
      return { color: a.color, x: p[0].toFixed(1), y: p[1].toFixed(1), w: (Math.abs(a.x2 - a.x1) * s).toFixed(1), h: (Math.abs(a.y2 - a.y1) * s).toFixed(1) };
    }),
    scale: { km, px: Math.round(km / kmPerPx) },
    attribution: 'Batas wilayah: BPS (HDX COD-AB)',
  };
}

module.exports = { buildLewotobiMap };
