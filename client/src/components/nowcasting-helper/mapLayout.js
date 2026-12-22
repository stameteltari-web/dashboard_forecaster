import { geometryToPath, labelPoint, project } from '@/utils/geoProject';

/** Kanvas peta Helper Nowcasting (satuan viewBox). */
export const MAP_W = 1600;
export const MAP_H = 1130;

export const COLORS = {
  sea: '#0B2E66',
  none: '#B9DA9C',
  PERINGATAN: '#F7941D',
  MELUAS: '#FFEB2E',
};

const FLORES_BARAT = ['Manggarai Barat', 'Manggarai', 'Manggarai Timur', 'Ngada', 'Nagekeo', 'Ende'];
const FLORES_TIMUR = ['Sikka', 'Flores Timur', 'Lembata', 'Alor'];
const TIMOR = ['Kota Kupang', 'Kupang', 'Timor Tengah Selatan', 'Timor Tengah Utara', 'Belu', 'Malaka', 'Rote Ndao'];
const SUMBA = ['Sumba Barat Daya', 'Sumba Barat', 'Sumba Tengah', 'Sumba Timur'];
const SABU = ['Sabu Raijua'];

/** Susunan panel per tab: kotak [x, y, w, h] di kanvas. Skala tiap panel berbeda. */
export const VIEWS = [
  {
    id: 'semua',
    label: 'Semua',
    panels: [
      { id: 'flores', title: 'P. Flores, Lembata & Alor', kab: [...FLORES_BARAT, ...FLORES_TIMUR], box: [16, 16, 1568, 326] },
      { id: 'timor', title: 'P. Timor & Rote', kab: TIMOR, box: [16, 358, 920, 756] },
      { id: 'sumba', title: 'P. Sumba', kab: SUMBA, box: [952, 358, 632, 420] },
      { id: 'sabu', title: 'Sabu Raijua', kab: SABU, box: [952, 794, 632, 320] },
    ],
  },
  { id: 'timor', label: 'Timor & Rote', panels: [{ id: 'timor', title: 'P. Timor & Rote', kab: TIMOR, box: [16, 16, 1568, 1098] }] },
  {
    id: 'flores',
    label: 'Flores & Alor',
    panels: [
      { id: 'flores-barat', title: 'Flores bagian barat', kab: FLORES_BARAT, box: [16, 16, 1568, 555] },
      { id: 'flores-timur', title: 'Flores bagian timur, Lembata & Alor', kab: FLORES_TIMUR, box: [16, 587, 1568, 527] },
    ],
  },
  { id: 'sumba', label: 'Sumba', panels: [{ id: 'sumba', title: 'P. Sumba', kab: SUMBA, box: [16, 16, 1568, 1098] }] },
  { id: 'sabu', label: 'Sabu', panels: [{ id: 'sabu', title: 'Sabu Raijua', kab: SABU, box: [16, 16, 1568, 1098] }] },
];

function bounds(geometry) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  const walk = (c) => {
    if (typeof c[0] === 'number') {
      const [x, y] = project(c[0], c[1]);
      if (x < b[0]) b[0] = x;
      if (y < b[1]) b[1] = y;
      if (x > b[2]) b[2] = x;
      if (y > b[3]) b[3] = y;
    } else c.forEach(walk);
  };
  walk(geometry.coordinates);
  return b;
}

/** GeoJSON → bentuk siap gambar (sekali saja). */
export function buildShapes(kecGeo, kabGeo) {
  return {
    kec: kecGeo.features.map((f) => ({
      code: f.properties.adm3_pcode,
      name: f.properties.adm3_name,
      kab: f.properties.adm2_name,
      d: geometryToPath(f.geometry),
      label: labelPoint(f.geometry),
      bounds: bounds(f.geometry),
    })),
    kab: kabGeo.features.map((f) => ({
      name: f.properties.adm2_name,
      d: geometryToPath(f.geometry),
      label: labelPoint(f.geometry),
      bounds: bounds(f.geometry),
    })),
  };
}

/** Panel + transformasi (satuan proyeksi → kanvas) agar kabupatennya mengisi kotak. */
export function layoutPanels(viewId, shapes) {
  const view = VIEWS.find((v) => v.id === viewId) || VIEWS[0];
  return view.panels.map((p) => {
    const kab = shapes.kab.filter((k) => p.kab.includes(k.name));
    const kec = shapes.kec.filter((k) => p.kab.includes(k.kab));
    const b = kab.reduce((a, k) => [
      Math.min(a[0], k.bounds[0]), Math.min(a[1], k.bounds[1]), Math.max(a[2], k.bounds[2]), Math.max(a[3], k.bounds[3]),
    ], [Infinity, Infinity, -Infinity, -Infinity]);
    const [x, y, w, h] = p.box;
    const pad = 18;
    const top = 44;
    const s = Math.min((w - pad * 2) / (b[2] - b[0]), (h - top - pad) / (b[3] - b[1]));
    const tx = x + w / 2 - ((b[0] + b[2]) / 2) * s;
    const ty = y + top + (h - top - pad) / 2 - ((b[1] + b[3]) / 2) * s;
    return { ...p, kabShapes: kab, kecShapes: kec, s, tx, ty };
  });
}

const overlaps = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/**
 * Penempatan label tanpa tabrakan. Label kabupaten selalu tampil (digeser naik/turun bila perlu);
 * label kecamatan yang tidak muat dilewati (muncul saat di-zoom; nama tetap ada di tooltip & daftar).
 */
export function placeLabels(panels, { zoom, showKec, showKab, isMarked }) {
  const placed = [];
  const out = { kab: [], kec: [], skipped: 0 };
  const boxAt = (cx, cy, w, h) => [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];

  if (showKab) {
    const size = 19 / zoom;
    panels.forEach((p) => p.kabShapes.forEach((k) => {
      const text = k.name.toUpperCase();
      const w = text.length * size * 0.68 + size * 0.8;
      const h = size * 1.5;
      const cx = Math.min(Math.max(p.tx + k.label[0] * p.s, p.box[0] + w / 2 + 4), p.box[0] + p.box[2] - w / 2 - 4);
      const cy = p.ty + k.label[1] * p.s;
      const dy = [0, 1, -1, 2, -2, 3, -3].find((n) => !placed.some((b) => overlaps(b, boxAt(cx, cy + n * h * 1.08, w, h)))) ?? 0;
      const y = cy + dy * h * 1.08;
      placed.push(boxAt(cx, y, w, h));
      out.kab.push({ key: k.name, text, x: cx, y, w, h, size });
    }));
  }
  if (showKec) {
    const size = 20 / zoom;
    const list = panels.flatMap((p) => p.kecShapes.map((k) => ({ k, p, area: (k.bounds[2] - k.bounds[0]) * (k.bounds[3] - k.bounds[1]) })));
    list.sort((a, b) => Number(isMarked(b.k.code)) - Number(isMarked(a.k.code)) || b.area - a.area);
    list.forEach(({ k, p }) => {
      const x = p.tx + k.label[0] * p.s;
      const y = p.ty + k.label[1] * p.s;
      const box = boxAt(x, y, k.name.length * size * 0.56, size * 1.1);
      if (placed.some((b) => overlaps(b, box))) { out.skipped += 1; return; }
      placed.push(box);
      out.kec.push({ key: k.code, text: k.name, x, y, size });
    });
  }
  return out;
}
