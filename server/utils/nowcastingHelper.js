const fs = require('fs');
const path = require('path');
const PizZip = require('pizzip');
const shapefile = require('shapefile');

const MAPS_DIR = path.join(__dirname, '../uploads/maps');
const MAP_GEOJSON_PATH = path.join(MAPS_DIR, 'nowcasting_map.geojson');
const MAP_META_PATH = path.join(MAPS_DIR, 'nowcasting_map_meta.json');

const DEFAULT_INSETS = [
  { id: 'flores', title: 'P. Flores', minLon: 119.75, maxLon: 125.2, minLat: -9.05, maxLat: -8.05 },
  { id: 'timor', title: '', minLon: 122.7, maxLon: 125.25, minLat: -10.95, maxLat: -8.9 },
  { id: 'sumba', title: 'P. Sumba', minLon: 118.9, maxLon: 120.95, minLat: -10.45, maxLat: -9.2 },
  { id: 'sabu', title: 'Sabu', minLon: 121.45, maxLon: 122.3, minLat: -10.75, maxLat: -10.3 },
];

function ensureMapsDir() {
  if (!fs.existsSync(MAPS_DIR)) {
    fs.mkdirSync(MAPS_DIR, { recursive: true });
  }
}

function roundCoords(coords, precision = 4) {
  if (!Array.isArray(coords)) return coords;
  if (typeof coords[0] === 'number') {
    const factor = 10 ** precision;
    return [
      Math.round(coords[0] * factor) / factor,
      Math.round(coords[1] * factor) / factor,
    ];
  }
  return coords.map((c) => roundCoords(c, precision));
}

function simplifyGeoJson(geojson) {
  const features = Array.isArray(geojson?.features) ? geojson.features : [];
  return {
    type: 'FeatureCollection',
    features: features
      .filter((f) => f && f.geometry && f.geometry.coordinates)
      .map((f, idx) => ({
        type: 'Feature',
        id: f.id ?? idx,
        properties: f.properties || {},
        geometry: {
          type: f.geometry.type,
          coordinates: roundCoords(f.geometry.coordinates, 4),
        },
      })),
  };
}

function detectFieldKeys(features) {
  const sampleProps = features[0]?.properties || {};
  const keys = Object.keys(sampleProps);
  const findMatch = (candidates) => {
    for (const c of candidates) {
      const hit = keys.find((k) => k.toLowerCase() === c.toLowerCase());
      if (hit) return hit;
    }
    for (const c of candidates) {
      const hit = keys.find((k) => k.toLowerCase().includes(c.toLowerCase()));
      if (hit) return hit;
    }
    return keys[0] || '';
  };

  const kabKey = findMatch(['WADMKK', 'KAB_KOTA', 'KABUPATEN', 'NAME_2', 'NAMA_KAB', 'KOKAB', 'KAB']);
  const kecKey = findMatch(['WADMKC', 'KECAMATAN', 'NAME_3', 'NAMA_KEC', 'NAMOBJ', 'KEC']);
  return { keys, kabKey, kecKey };
}

function buildHierarchy(features, kabKey, kecKey) {
  const map = new Map();
  for (const f of features) {
    const props = f.properties || {};
    const kab = String(props[kabKey] || '').trim();
    const kec = String(props[kecKey] || '').trim();
    if (!kab || !kec) continue;
    if (!map.has(kab)) map.set(kab, new Set());
    map.get(kab).add(kec);
  }
  return Array.from(map.entries())
    .sort((a, b) => a[0].localeCompare(b[0], 'id'))
    .map(([kabupaten, kecSet]) => ({
      kabupaten,
      kecamatan: Array.from(kecSet).sort((a, b) => a.localeCompare(b, 'id')),
    }));
}

async function parseUploadedMapFile(file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  let geojson = null;

  if (ext === '.geojson' || ext === '.json') {
    const raw = fs.readFileSync(file.path, 'utf-8');
    geojson = JSON.parse(raw);
    if (geojson.type !== 'FeatureCollection' || !Array.isArray(geojson.features)) {
      throw new Error('File GeoJSON harus berupa FeatureCollection yang valid.');
    }
  } else if (ext === '.zip') {
    const zipBuf = fs.readFileSync(file.path);
    const zip = new PizZip(zipBuf);
    const entryNames = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
    const shpName = entryNames.find((n) => n.toLowerCase().endsWith('.shp'));
    if (!shpName) {
      throw new Error('File ZIP tidak berisi file .shp');
    }
    const baseName = shpName.slice(0, -4).toLowerCase();
    const dbfName =
      entryNames.find((n) => n.toLowerCase() === `${baseName}.dbf`) ||
      entryNames.find((n) => n.toLowerCase().endsWith('.dbf'));

    const shpBuffer = zip.files[shpName].asNodeBuffer();
    const dbfBuffer = dbfName ? zip.files[dbfName].asNodeBuffer() : undefined;

    const features = [];
    const source = await shapefile.open(shpBuffer, dbfBuffer, { encoding: 'utf-8' });
    while (true) {
      const result = await source.read();
      if (result.done) break;
      if (result.value) features.push(result.value);
    }
    geojson = { type: 'FeatureCollection', features };
  } else if (ext === '.shp') {
    const shpBuffer = fs.readFileSync(file.path);
    const features = [];
    const source = await shapefile.open(shpBuffer, undefined, { encoding: 'utf-8' });
    while (true) {
      const result = await source.read();
      if (result.done) break;
      if (result.value) features.push(result.value);
    }
    geojson = { type: 'FeatureCollection', features };
  } else {
    throw new Error('Format file tidak didukung. Gunakan .zip (SHP+DBF), .shp, atau .geojson/.json');
  }

  const cleaned = simplifyGeoJson(geojson);
  if (cleaned.features.length === 0) {
    throw new Error('Peta tidak memiliki poligon/fitur yang valid.');
  }

  const { keys, kabKey, kecKey } = detectFieldKeys(cleaned.features);
  ensureMapsDir();
  fs.writeFileSync(MAP_GEOJSON_PATH, JSON.stringify(cleaned), 'utf-8');

  const existingMeta = getMapMeta();
  const meta = {
    fileName: file.originalname,
    uploadedAt: new Date().toISOString(),
    featureCount: cleaned.features.length,
    availableFields: keys,
    kabKey: existingMeta?.kabKey && keys.includes(existingMeta.kabKey) ? existingMeta.kabKey : kabKey,
    kecKey: existingMeta?.kecKey && keys.includes(existingMeta.kecKey) ? existingMeta.kecKey : kecKey,
    layoutMode: existingMeta?.layoutMode || 'ntt_inset',
    insets: existingMeta?.insets || DEFAULT_INSETS,
  };
  fs.writeFileSync(MAP_META_PATH, JSON.stringify(meta, null, 2), 'utf-8');

  return { meta, hierarchy: buildHierarchy(cleaned.features, meta.kabKey, meta.kecKey) };
}

function getMapMeta() {
  if (fs.existsSync(MAP_META_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(MAP_META_PATH, 'utf-8'));
    } catch {
      return null;
    }
  }
  return null;
}

function saveMapMeta(updates) {
  ensureMapsDir();
  const current = getMapMeta() || {
    availableFields: [],
    kabKey: 'WADMKK',
    kecKey: 'WADMKC',
    layoutMode: 'ntt_inset',
    insets: DEFAULT_INSETS,
  };
  const next = { ...current, ...updates };
  fs.writeFileSync(MAP_META_PATH, JSON.stringify(next, null, 2), 'utf-8');
  return next;
}

function getStoredMapData() {
  const meta = getMapMeta();
  if (!fs.existsSync(MAP_GEOJSON_PATH)) {
    return { hasMap: false, meta: meta || { layoutMode: 'ntt_inset', insets: DEFAULT_INSETS }, geojson: null, hierarchy: [] };
  }
  const geojson = JSON.parse(fs.readFileSync(MAP_GEOJSON_PATH, 'utf-8'));
  const kabKey = meta?.kabKey || 'WADMKK';
  const kecKey = meta?.kecKey || 'WADMKC';
  return {
    hasMap: true,
    meta,
    geojson,
    hierarchy: buildHierarchy(geojson.features || [], kabKey, kecKey),
  };
}

const BULAN_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

function formatTanggalIndo(tglStr) {
  if (!tglStr) return '';
  const parts = String(tglStr).slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return tglStr;
  const [y, m, d] = parts;
  return `${d} ${BULAN_ID[m - 1] || ''} ${y}`;
}

function formatWilayahLines(groups, useBold = true) {
  if (!Array.isArray(groups) || groups.length === 0) return '-';
  const lines = groups
    .filter((g) => g && g.kabupaten && Array.isArray(g.kecamatan) && g.kecamatan.length > 0)
    .map((g, idx, arr) => {
      const kabLabel = useBold ? `*${g.kabupaten}:*` : `${g.kabupaten}:`;
      const kecList = g.kecamatan.join(', ');
      const suffix = idx === arr.length - 1 ? ',  dan sekitarnya.' : ', ';
      return `${kabLabel} ${kecList}${suffix}`;
    });
  return lines.length > 0 ? lines.join('\n') : '-';
}

function generateNowcastingTexts(payload) {
  const modePrefix = payload.product_mode === 'UPDATE' ? 'UPDATE ' : '';
  const verbPhrase = payload.product_mode === 'UPDATE' ? 'masih berpotensi terjadi' : 'berpotensi terjadi';
  const wilayah = payload.wilayah || 'Nusa Tenggara Timur';
  const tglIndo = formatTanggalIndo(payload.tgl_id);
  const zona = payload.zona_waktu || 'WITA';
  const jamBuat = payload.jam_buat || '00:00';
  const jamBerlaku = payload.jam_berlaku || '00:10';
  const jamBerakhir = payload.jam_berakhir || '03:00';
  const fenomena = payload.fenomena || 'Hujan Lebat';
  const unitOrg = payload.unit_organisasi || `Prakirawan BMKG ${wilayah}`;
  const laman = payload.laman_resmi || 'https://nowcasting.bmkg.go.id';

  const peringatanGroups = Array.isArray(payload.peringatan_json) ? payload.peringatan_json : [];
  const meluasGroups = Array.isArray(payload.meluas_json) ? payload.meluas_json : [];

  const peringatanWa = formatWilayahLines(peringatanGroups, true);
  const peringatanPlain = formatWilayahLines(peringatanGroups, false);

  const hasMeluas = meluasGroups.some((g) => Array.isArray(g.kecamatan) && g.kecamatan.length > 0);
  const meluasWa = hasMeluas ? `\n*Dan dapat meluas ke* wilayah \n${formatWilayahLines(meluasGroups, true)}\n` : '';
  const meluasPlain = hasMeluas ? `\nDan dapat meluas ke wilayah \n${formatWilayahLines(meluasGroups, false)}\n` : '';

  const narrative_wa = [
    `*${modePrefix}Peringatan Dini Cuaca ${wilayah}* tgl ${tglIndo} pkl ${jamBuat} ${zona} ${verbPhrase} ${fenomena} pada pkl. ${jamBerlaku} ${zona} di `,
    peringatanWa,
    meluasWa + `*Kondisi ini diperkirakan masih akan berlangsung* hingga pkl ${jamBerakhir} ${zona}`,
    '',
    unitOrg,
    laman,
  ].join('\n');

  const narrative_plain = [
    `${modePrefix}Peringatan Dini Cuaca ${wilayah} tgl ${tglIndo} pkl ${jamBuat} ${zona} ${verbPhrase} ${fenomena} pada pkl. ${jamBerlaku} ${zona} di `,
    peringatanPlain,
    meluasPlain + `Kondisi ini diperkirakan masih akan berlangsung hingga pkl ${jamBerakhir} ${zona}`,
    '',
    unitOrg,
    laman,
  ].join('\n');

  return { narrative_wa, narrative_plain };
}

module.exports = {
  parseUploadedMapFile,
  getStoredMapData,
  getMapMeta,
  saveMapMeta,
  generateNowcastingTexts,
  DEFAULT_INSETS,
};
