// Geometri peta NTT (22 kab/kota) untuk infografis EJS: GeoJSON BPS (server/data/geo) → path SVG.
// Proyeksi equirectangular dengan koreksi cos(lintang) + simplifikasi Douglas-Peucker; hasil di-cache.
// Hanya geometri: pewarnaan per level dikerjakan di infographicDataEnricher (buildPetaHarian).
const { loadLayer } = require('./geoData');

// Nama BPS (adm2_name) → nama master form (NTT_KABUPATEN di infographicDataEnricher).
const BPS_TO_MASTER = {
  Kupang: 'Kabupaten Kupang',
  'Timor Tengah Selatan': 'TTS',
  'Timor Tengah Utara': 'TTU',
};

// Kanvas peta utama (px). Lebar menyesuaikan area isi slide (1080 - 2×60).
const MAP_W = 960;
const PAD = { top: 46, right: 10, bottom: 34, left: 10 };
const SIMPLIFY_PX = 0.6;
const MIN_RING_AREA_PX = 3; // pulau sangat kecil (< 3 px²) tidak digambar

// Inset Kota & Kab. Kupang: kotak lon/lat yang diperbesar.
const INSET_BBOX = [123.38, -10.36, 123.86, -10.02]; // [minLon, minLat, maxLon, maxLat]
const INSET_W = 300;

// Posisi label (px relatif titik tengah wilayah). 'in' = di dalam wilayah, lainnya = callout dengan garis.
// Flores sempit memanjang, jadi labelnya dipindah bergantian ke utara/selatan pulau.
const LABELS = {
  'Manggarai Barat': { lines: ['Manggarai', 'Barat'], dx: -18, dy: -62 },
  Manggarai: { lines: ['Manggarai'], dx: 0, dy: 58 },
  'Manggarai Timur': { lines: ['Manggarai', 'Timur'], dx: 6, dy: -66 },
  Ngada: { lines: ['Ngada'], dx: 0, dy: 60 },
  Nagekeo: { lines: ['Nagekeo'], dx: 0, dy: -64 },
  Ende: { lines: ['Ende'], dx: 0, dy: 56 },
  Sikka: { lines: ['Sikka'], dx: 0, dy: -60 },
  'Flores Timur': { lines: ['Flores', 'Timur'], dx: 0, dy: 62 },
  Lembata: { lines: ['Lembata'], dx: 0, dy: -52 },
  Alor: { lines: ['Alor'], dx: 0, dy: 0, inside: true },
  'Sumba Barat Daya': { lines: ['Sumba', 'Barat Daya'], dx: 6, dy: 72 },
  'Sumba Barat': { lines: ['Sumba', 'Barat'], dx: -14, dy: -64 },
  'Sumba Tengah': { lines: ['Sumba', 'Tengah'], dx: 10, dy: -60 },
  'Sumba Timur': { lines: ['Sumba Timur'], dx: 0, dy: 0, inside: true },
  'Sabu Raijua': { lines: ['Sabu Raijua'], dx: 0, dy: 34 },
  'Rote Ndao': { lines: ['Rote Ndao'], dx: -10, dy: 34 },
  'Kabupaten Kupang': { lines: ['Kab.', 'Kupang'], dx: -14, dy: -6, inside: true },
  'Kota Kupang': { lines: ['Kota', 'Kupang'], dx: -64, dy: 26 },
  TTS: { lines: ['TTS'], dx: 0, dy: 0, inside: true },
  TTU: { lines: ['TTU'], dx: 0, dy: 0, inside: true },
  Belu: { lines: ['Belu'], dx: 0, dy: 0, inside: true },
  Malaka: { lines: ['Malaka'], dx: 0, dy: 0, inside: true },
};

let cache = null;

function polygonsOf(geometry) {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return [geometry.coordinates];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates;
  return [];
}

function ringArea(pts) {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]);
  return a / 2;
}

function ringCentroid(pts) {
  let a = 0; let cx = 0; let cy = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const f = pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
    a += f; cx += (pts[j][0] + pts[i][0]) * f; cy += (pts[j][1] + pts[i][1]) * f;
  }
  if (!a) return pts[0];
  return [cx / (3 * a), cy / (3 * a)];
}

// Douglas-Peucker iteratif (cincin tertutup: titik awal & akhir dipertahankan).
function simplify(pts, tol) {
  if (pts.length <= 4) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = 1; keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  const tol2 = tol * tol;
  while (stack.length) {
    const [s, e] = stack.pop();
    const [ax, ay] = pts[s]; const [bx, by] = pts[e];
    const dx = bx - ax; const dy = by - ay; const len2 = dx * dx + dy * dy;
    let maxD = -1; let idx = -1;
    for (let i = s + 1; i < e; i++) {
      const [px, py] = pts[i];
      let d2;
      if (!len2) d2 = (px - ax) ** 2 + (py - ay) ** 2;
      else {
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
        d2 = (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2;
      }
      if (d2 > maxD) { maxD = d2; idx = i; }
    }
    if (maxD > tol2 && idx > 0) { keep[idx] = 1; stack.push([s, idx], [idx, e]); }
  }
  return pts.filter((_, i) => keep[i]);
}

function ringsToPath(rings) {
  return rings.map((r) => `M${r.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('L')}Z`).join('');
}

function makeProjector(bbox, width, pad) {
  const k = Math.cos(((bbox[1] + bbox[3]) / 2) * Math.PI / 180);
  const scale = (width - pad.left - pad.right) / ((bbox[2] - bbox[0]) * k);
  const height = Math.round((bbox[3] - bbox[1]) * scale + pad.top + pad.bottom);
  const project = ([lon, lat]) => [pad.left + (lon - bbox[0]) * k * scale, pad.top + (bbox[3] - lat) * scale];
  return { project, height, scale };
}

function buildRegions(features, project, { clipBbox } = {}) {
  return features.map((f) => {
    const bpsName = f.properties.adm2_name;
    const id = BPS_TO_MASTER[bpsName] || bpsName;
    const rings = [];
    let main = null; let mainArea = 0;
    polygonsOf(f.geometry).forEach((poly) => {
      if (clipBbox) {
        const outer = poly[0];
        const hit = outer.some(([x, y]) => x >= clipBbox[0] - 0.05 && x <= clipBbox[2] + 0.05 && y >= clipBbox[1] - 0.05 && y <= clipBbox[3] + 0.05);
        if (!hit) return;
      }
      poly.forEach((ring, ringIdx) => {
        const pts = simplify(ring.map(project), SIMPLIFY_PX);
        const area = Math.abs(ringArea(pts));
        if (pts.length < 4 || area < MIN_RING_AREA_PX) return;
        rings.push(pts);
        if (ringIdx === 0 && area > mainArea) { mainArea = area; main = pts; }
      });
    });
    return { id, bpsName, d: ringsToPath(rings), centroid: main ? ringCentroid(main) : null };
  }).filter((r) => r.d);
}

/**
 * Geometri peta NTT (cache). null bila layer tidak bisa dibaca.
 * { width, height, viewBox, regions[{id, d, centroid, label{lines, x, y, anchorX, anchorY, inside}}],
 *   inset{ width, height, viewBox, regions[{id, d}], focus{x,y,w,h} (kotak inset di peta utama), kotaPoint }, attribution }
 */
function getNttMapGeometry() {
  if (cache) return cache;
  const layer = loadLayer('ntt_kabkota');
  if (!layer || !Array.isArray(layer.features)) return null;

  let b = [Infinity, Infinity, -Infinity, -Infinity];
  layer.features.forEach((f) => polygonsOf(f.geometry).forEach((p) => p[0].forEach(([x, y]) => {
    b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
  })));

  const main = makeProjector(b, MAP_W, PAD);
  const regions = buildRegions(layer.features, main.project).map((r) => {
    const spec = LABELS[r.id] || { lines: [r.id], dx: 0, dy: 0, inside: true };
    const [cx, cy] = r.centroid || [0, 0];
    return {
      id: r.id,
      d: r.d,
      centroid: [Number(cx.toFixed(1)), Number(cy.toFixed(1))],
      label: {
        lines: spec.lines,
        inside: !!spec.inside,
        anchorX: Number(cx.toFixed(1)),
        anchorY: Number(cy.toFixed(1)),
        x: Number((cx + spec.dx).toFixed(1)),
        y: Number((cy + spec.dy).toFixed(1)),
      },
    };
  });

  // Inset: proyeksi tersendiri dengan skala besar, hanya poligon di sekitar Kupang.
  const insetProj = makeProjector(INSET_BBOX, INSET_W, { top: 0, right: 0, bottom: 0, left: 0 });
  const kupangFeatures = layer.features.filter((f) => ['Kupang', 'Kota Kupang'].includes(f.properties.adm2_name));
  const insetRegions = buildRegions(kupangFeatures, insetProj.project, { clipBbox: INSET_BBOX }).map((r) => ({
    id: r.id,
    d: r.d,
    centroid: r.centroid ? [Number(r.centroid[0].toFixed(1)), Number(r.centroid[1].toFixed(1))] : null,
  }));
  const [fx1, fy1] = main.project([INSET_BBOX[0], INSET_BBOX[3]]);
  const [fx2, fy2] = main.project([INSET_BBOX[2], INSET_BBOX[1]]);
  const kota = regions.find((r) => r.id === 'Kota Kupang');

  cache = {
    width: MAP_W,
    height: main.height,
    viewBox: `0 0 ${MAP_W} ${main.height}`,
    regions,
    inset: {
      width: INSET_W,
      height: insetProj.height,
      viewBox: `0 0 ${INSET_W} ${insetProj.height}`,
      regions: insetRegions,
      focus: { x: Number(fx1.toFixed(1)), y: Number(fy1.toFixed(1)), w: Number((fx2 - fx1).toFixed(1)), h: Number((fy2 - fy1).toFixed(1)) },
      kotaPoint: kota ? kota.centroid : null,
    },
    attribution: 'Batas wilayah: BPS (HDX COD-AB)',
  };
  return cache;
}

module.exports = { getNttMapGeometry, BPS_TO_MASTER };
