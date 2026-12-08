export const PERBAN_FENOMENA_OPTIONS = [
  'Hujan Lebat',
  'Kilat/Petir',
  'Angin Kencang',
  'Hujan Lebat disertai Kilat/Petir',
  'Hujan Lebat disertai Angin Kencang',
  'Hujan Lebat disertai Kilat/Petir dan Angin Kencang',
];

export const ZONA_WAKTU_OPTIONS = ['WIB', 'WITA', 'WIT'];

const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export function formatTanggalIndo(tglStr) {
  if (!tglStr) return '';
  const parts = String(tglStr).slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return tglStr;
  const [y, m, d] = parts;
  return `${d} ${BULAN_ID[m - 1] || ''} ${y}`;
}

export function formatHariTanggalIndo(tglStr) {
  if (!tglStr) return '';
  const parts = String(tglStr).slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return tglStr;
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  const hari = HARI_ID[dt.getDay()] || '';
  return `${hari}, ${d} ${BULAN_ID[m - 1] || ''} ${y}`;
}

export function formatWilayahLines(groups, useBold = true) {
  if (!Array.isArray(groups) || groups.length === 0) return '-';
  const valid = groups.filter((g) => g && g.kabupaten && Array.isArray(g.kecamatan) && g.kecamatan.length > 0);
  if (valid.length === 0) return '-';
  return valid
    .map((g, idx) => {
      const kabLabel = useBold ? `*${g.kabupaten}:*` : `${g.kabupaten}:`;
      const kecList = g.kecamatan.join(', ');
      const suffix = idx === valid.length - 1 ? ',  dan sekitarnya.' : ', ';
      return `${kabLabel} ${kecList}${suffix}`;
    })
    .join('\n');
}

export function buildNowcastingTexts(form) {
  const modePrefix = form.product_mode === 'UPDATE' ? 'UPDATE ' : '';
  const verbPhrase = form.product_mode === 'UPDATE' ? 'masih berpotensi terjadi' : 'berpotensi terjadi';
  const wilayah = form.wilayah || 'Nusa Tenggara Timur';
  const tglIndo = formatTanggalIndo(form.tgl_id);
  const zona = form.zona_waktu || 'WITA';
  const jamBuat = form.jam_buat || '00:00';
  const jamBerlaku = form.jam_berlaku || '00:10';
  const jamBerakhir = form.jam_berakhir || '03:00';
  const fenomena = form.fenomena || 'Hujan Lebat';
  const unitOrg = form.unit_organisasi || `Prakirawan BMKG ${wilayah}`;
  const laman = form.laman_resmi || 'https://nowcasting.bmkg.go.id';

  const peringatanWa = formatWilayahLines(form.peringatan_json, true);
  const peringatanPlain = formatWilayahLines(form.peringatan_json, false);

  const hasMeluas = Array.isArray(form.meluas_json) && form.meluas_json.some((g) => g.kecamatan?.length > 0);
  const meluasWa = hasMeluas ? `\n*Dan dapat meluas ke* wilayah \n${formatWilayahLines(form.meluas_json, true)}\n` : '\n';
  const meluasPlain = hasMeluas ? `\nDan dapat meluas ke wilayah \n${formatWilayahLines(form.meluas_json, false)}\n` : '\n';

  const narrative_wa = [
    `*${modePrefix}Peringatan Dini Cuaca ${wilayah}* tgl ${tglIndo} pkl ${jamBuat} ${zona} ${verbPhrase} ${fenomena} pada pkl. ${jamBerlaku} ${zona} di `,
    peringatanWa,
    `${meluasWa}*Kondisi ini diperkirakan masih akan berlangsung* hingga pkl ${jamBerakhir} ${zona}`,
    '',
    unitOrg,
    laman,
  ].join('\n');

  const narrative_plain = [
    `${modePrefix}Peringatan Dini Cuaca ${wilayah} tgl ${tglIndo} pkl ${jamBuat} ${zona} ${verbPhrase} ${fenomena} pada pkl. ${jamBerlaku} ${zona} di `,
    peringatanPlain,
    `${meluasPlain}Kondisi ini diperkirakan masih akan berlangsung hingga pkl ${jamBerakhir} ${zona}`,
    '',
    unitOrg,
    laman,
  ].join('\n');

  return { narrative_wa, narrative_plain };
}

export function normalizeRegionName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/^kabupaten\s+/i, '')
    .replace(/^kab\.?\s+/i, '')
    .replace(/^kota\s+/i, '')
    .replace(/[^a-z0-9]/g, '');
}

export function groupsToSelectionSet(groups = []) {
  const set = new Set();
  for (const g of groups) {
    if (!g?.kabupaten || !Array.isArray(g.kecamatan)) continue;
    const normKab = normalizeRegionName(g.kabupaten);
    for (const kec of g.kecamatan) {
      set.add(`${normKab}||${normalizeRegionName(kec)}`);
    }
  }
  return set;
}

/**
 * Parse a pasted BMKG Nowcasting text (e.g. from WhatsApp) into structured fields
 */
export function parseNowcastingText(rawText) {
  const text = String(rawText || '').replace(/\r/g, '');
  const result = {};

  if (/UPDATE\s+Peringatan Dini Cuaca/i.test(text)) {
    result.product_mode = 'UPDATE';
  } else if (/Peringatan Dini Cuaca/i.test(text)) {
    result.product_mode = 'BARU';
  }

  const timeMatches = [...text.matchAll(/pkl\.?\s*(\d{1,2}[:.]\d{2})\s*(WIB|WITA|WIT)/gi)];
  if (timeMatches[0]) {
    result.jam_buat = timeMatches[0][1].replace('.', ':');
    result.zona_waktu = timeMatches[0][2].toUpperCase();
  }
  if (timeMatches[1]) {
    result.jam_berlaku = timeMatches[1][1].replace('.', ':');
  }
  if (timeMatches[2]) {
    result.jam_berakhir = timeMatches[2][1].replace('.', ':');
  }

  const fenMatch = text.match(/(?:masih\s+)?berpotensi\s+terjadi\s+(.+?)\s+pada\s+pkl/i);
  if (fenMatch) {
    result.fenomena = fenMatch[1].replace(/\*/g, '').trim();
  }

  const parseSection = (sectionText) => {
    const groups = [];
    const lines = sectionText.split('\n');
    let currentKab = null;
    for (const rawLine of lines) {
      const line = rawLine.replace(/\*/g, '').trim();
      if (!line) continue;
      const colonIdx = line.indexOf(':');
      if (colonIdx > 0) {
        currentKab = line.slice(0, colonIdx).trim();
        const rest = line.slice(colonIdx + 1).replace(/dan sekitarnya\.?$/i, '');
        const kecs = rest
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        if (kecs.length > 0) {
          groups.push({ kabupaten: currentKab, kecamatan: kecs });
        }
      }
    }
    return groups;
  };

  const meluasSplit = text.split(/\*?Dan dapat meluas ke\*?\s*wilayah/i);
  const firstPart = meluasSplit[0] || '';
  const diIdx = firstPart.search(/\bdi\s*\n|\bdi\s+\*?Kabupaten|\bdi\s+\*?Kota/i);
  if (diIdx !== -1) {
    result.peringatan_json = parseSection(firstPart.slice(diIdx + 2));
  }
  if (meluasSplit[1]) {
    const endPart = meluasSplit[1].split(/\*?Kondisi ini diperkirakan/i)[0] || '';
    result.meluas_json = parseSection(endPart);
  }

  return result;
}

function extractPoints(geometry) {
  const pts = [];
  if (!geometry) return pts;
  const polys = geometry.type === 'Polygon'
    ? [geometry.coordinates]
    : geometry.type === 'MultiPolygon'
      ? geometry.coordinates
      : [];
  for (const poly of polys) {
    for (const ring of poly) {
      // Sample every vertex (or step if very dense) for fast proximity check
      const step = ring.length > 150 ? Math.ceil(ring.length / 100) : 1;
      for (let i = 0; i < ring.length; i += step) {
        pts.push(ring[i]);
      }
    }
  }
  return pts;
}

function getBbox(pts) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, maxX, minY, maxY };
}

/**
 * Find neighboring kecamatan polygons close to currently selected Peringatan Dini polygons.
 */
export function findAdjacentKecamatan(
  geojson,
  meta,
  peringatanGroups = [],
  meluasGroups = [],
  rejectedSet = new Set()
) {
  const features = geojson?.features;
  if (!Array.isArray(features) || features.length === 0) return [];

  const kabKey = meta?.kabKey || 'WADMKK';
  const kecKey = meta?.kecKey || 'WADMKC';
  const peringatanSet = groupsToSelectionSet(peringatanGroups);
  if (peringatanSet.size === 0) return [];
  const meluasSet = groupsToSelectionSet(meluasGroups);

  const parsed = features.map((f) => {
    const props = f.properties || {};
    const kab = String(props[kabKey] || '').trim();
    const kec = String(props[kecKey] || '').trim();
    const key = `${normalizeRegionName(kab)}||${normalizeRegionName(kec)}`;
    const pts = extractPoints(f.geometry);
    const bbox = getBbox(pts);
    return { kab, kec, key, pts, bbox };
  });

  const activeItems = parsed.filter((item) => peringatanSet.has(item.key) && item.pts.length > 0);
  if (activeItems.length === 0) return [];

  const margin = 0.03; // ~3km bbox prefilter
  const maxDistSq = 0.018 * 0.018; // ~2km vertex/boundary proximity threshold
  const suggestions = new Map();

  for (const cand of parsed) {
    if (!cand.kab || !cand.kec || cand.pts.length === 0) continue;
    if (peringatanSet.has(cand.key) || meluasSet.has(cand.key) || rejectedSet.has(cand.key)) continue;

    let isNear = false;
    for (const act of activeItems) {
      if (
        cand.bbox.maxX + margin < act.bbox.minX ||
        cand.bbox.minX - margin > act.bbox.maxX ||
        cand.bbox.maxY + margin < act.bbox.minY ||
        cand.bbox.minY - margin > act.bbox.maxY
      ) {
        continue;
      }

      for (const [cx, cy] of cand.pts) {
        for (const [ax, ay] of act.pts) {
          const dx = cx - ax;
          const dy = cy - ay;
          if (dx * dx + dy * dy <= maxDistSq) {
            isNear = true;
            break;
          }
        }
        if (isNear) break;
      }
      if (isNear) break;
    }

    if (isNear && !suggestions.has(cand.key)) {
      suggestions.set(cand.key, { kabupaten: cand.kab, kecamatan: cand.kec, key: cand.key });
    }
  }

  return Array.from(suggestions.values()).sort((a, b) =>
    a.kabupaten.localeCompare(b.kabupaten, 'id') || a.kecamatan.localeCompare(b.kecamatan, 'id')
  );
}

