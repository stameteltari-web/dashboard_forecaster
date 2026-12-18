/**
 * Utilitas peta interaktif tanpa library: proyeksi equirectangular sederhana untuk wilayah NTT.
 * Satuan "proyeksi" = (bujur · cos φ0, −lintang) sehingga sumbu y ke bawah seperti SVG.
 */

export const COS0 = Math.cos((-8.6 * Math.PI) / 180);

/** [lon, lat] → [x, y] satuan proyeksi. */
export const project = (lon, lat) => [lon * COS0, -lat];

const polygonsOf = (geometry) => {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return [geometry.coordinates];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates;
  return [];
};

/** Geometri GeoJSON → atribut `d` path SVG (satuan proyeksi, 5 desimal). */
export function geometryToPath(geometry) {
  const out = [];
  polygonsOf(geometry).forEach((poly) => poly.forEach((ring) => {
    ring.forEach((c, i) => {
      const [x, y] = project(c[0], c[1]);
      out.push(`${i ? 'L' : 'M'}${x.toFixed(5)} ${y.toFixed(5)}`);
    });
    out.push('Z');
  }));
  return out.join('');
}

/** Titik label: centroid poligon terluas (satuan proyeksi). */
export function labelPoint(geometry) {
  let best = null;
  polygonsOf(geometry).forEach((poly) => {
    const ring = poly[0] || [];
    let a = 0;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < ring.length - 1; i += 1) {
      const [x0, y0] = project(ring[i][0], ring[i][1]);
      const [x1, y1] = project(ring[i + 1][0], ring[i + 1][1]);
      const f = x0 * y1 - x1 * y0;
      a += f;
      cx += (x0 + x1) * f;
      cy += (y0 + y1) * f;
    }
    if (!a) return;
    const area = Math.abs(a / 2);
    if (!best || area > best.area) best = { area, x: cx / (3 * a), y: cy / (3 * a) };
  });
  return best ? [best.x, best.y] : null;
}

/** 'Ile Bura' / 'Ilebura' / 'Kec. Ile-Bura' → 'ilebura' (sama dengan server utils/geoData.js). */
const ALIASES = { buyasari: 'buyasuri' };
export function normalizeName(s) {
  const k = String(s || '').toLowerCase().replace(/^(kec\.|kecamatan|kab\.|kabupaten|kota)\s*/, '').replace(/[^a-z]/g, '');
  return ALIASES[k] || k;
}

/** View yang memuat bbox [minLon, minLat, maxLon, maxLat] pada kanvas w × h. */
export function viewForBbox(bbox, w, h) {
  const [x0, y1] = project(bbox[0], bbox[1]);
  const [x1, y0] = project(bbox[2], bbox[3]);
  const s = Math.min(w / (x1 - x0), h / (y1 - y0));
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, s };
}
