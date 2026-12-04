const VALID_UTC_HOURS = ['00', '03', '06', '21'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

/**
 * Hitung validitas Departure (+3 jam) dan Arrival (+1 s/d +4 jam)
 */
function computeValidity(jamUtc) {
  const hour = parseInt(jamUtc, 10);
  if (Number.isNaN(hour)) {
    return { validDeparture: '-', validArrival: '-' };
  }
  const depStart = pad2(hour);
  const depEnd = pad2((hour + 3) % 24);
  const arrStart = pad2((hour + 1) % 24);
  const arrEnd = pad2((hour + 4) % 24);

  return {
    validDeparture: `${depStart}.00 UTC TO ${depEnd}.00 UTC`,
    validArrival: `${arrStart}.00 UTC TO ${arrEnd}.00 UTC`,
  };
}

/**
 * Format tanggal YYYY-MM-DD + offset hari menjadi YYYYMMDD
 */
function addDaysToCompactDate(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}${pad2(dt.getUTCMonth() + 1)}${pad2(dt.getUTCDate())}`;
}

/**
 * Format tanggal YYYY-MM-DD menjadi "Wednesday, 02-12-2026"
 */
function formatEnglishDocDate(dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '-';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return `${days[dt.getUTCDay()]}, ${pad2(d)}-${pad2(m)}-${y}`;
}

/**
 * Increment angka pada kode BOM dengan mempertahankan zero-padding
 * Contoh: incrementBomCode('IDY01409', 1) -> 'IDY01410'
 */
function incrementBomCode(prefix, baseDigits, offset) {
  const width = baseDigits.length;
  const num = parseInt(baseDigits, 10) + offset;
  return `${prefix}${String(num).padStart(width, '0')}`;
}

const BOM_BASE_CHARTS = [
  { key: 'bom_sigwx', label: 'BOM- SIGWX FL 250-600', baseUrl: 'https://www.bom.gov.au/fwo/aviation/', prefix: 'IDY', digits: '02737', ext: '.png' },
  { key: 'bom_fl050', label: 'BOM- WINDTEMP FL050', baseUrl: 'https://www.bom.gov.au/difacs/aviation/', prefix: 'IDX', digits: '0506', ext: '.png' },
  { key: 'bom_fl100', label: 'FL100', baseUrl: 'https://www.bom.gov.au/difacs/aviation/', prefix: 'IDX', digits: '0166', ext: '.png' },
  { key: 'bom_fl180', label: 'FL180', baseUrl: 'https://www.bom.gov.au/difacs/aviation/', prefix: 'IDX', digits: '0162', ext: '.png' },
  { key: 'bom_fl240', label: 'FL240', baseUrl: 'https://www.bom.gov.au/difacs/aviation/', prefix: 'IDX', digits: '0206', ext: '.png' },
  { key: 'bom_fl300', label: 'FL300', baseUrl: 'https://www.bom.gov.au/difacs/aviation/', prefix: 'IDX', digits: '0202', ext: '.png' },
  { key: 'bom_fl340', label: 'FL340', baseUrl: 'https://www.bom.gov.au/difacs/aviation/', prefix: 'IDX', digits: '0190', ext: '.png' },
  { key: 'bom_fl390', label: 'FL390', baseUrl: 'https://www.bom.gov.au/difacs/aviation/', prefix: 'IDX', digits: '0198', ext: '.png' },
  { key: 'bom_fl450', label: 'FL450', baseUrl: 'https://www.bom.gov.au/fwo/aviation/', prefix: 'IDY', digits: '01409', ext: '.png' },
  { key: 'bom_fl530', label: 'FL530', baseUrl: 'https://www.bom.gov.au/fwo/aviation/', prefix: 'IDY', digits: '01414', ext: '.png' },
];

/**
 * Bangun 13 URL asset berdasarkan tanggal (YYYY-MM-DD) & jam UTC ('00'|'03'|'06'|'21')
 * Aturan:
 * - SIGWX CHART: jam 03 -> pakai 06; jam 21 -> pakai 00 hari berikutnya
 * - BOM SIGWX & WINDTEMP: tiap +6 jam angka link +1; jam 03 -> pakai 06 (+1); jam 21 -> pakai 00 (+0)
 */
function buildFlightAssetUrls(dateStr, jamUtc) {
  const jam = VALID_UTC_HOURS.includes(jamUtc) ? jamUtc : '00';

  // 1. SIGWX BMKG
  let sigwxDateCompact = addDaysToCompactDate(dateStr, 0);
  let sigwxHour = jam;
  if (jam === '03') {
    sigwxHour = '06';
  } else if (jam === '21') {
    sigwxDateCompact = addDaysToCompactDate(dateStr, 1);
    sigwxHour = '00';
  }
  const sigwxUrl = `https://web-aviation.bmkg.go.id/storage/photos/2/sigwx_${sigwxDateCompact}${sigwxHour}00.jpeg`;

  // 2. BOM offset
  const bomOffset = (jam === '03' || jam === '06') ? 1 : 0;

  const assets = [
    {
      key: 'himawari_eh',
      label: 'HIMAWARI-9 EH',
      url: 'https://inderaja.bmkg.go.id/IMAGE/HIMA/H08_EH_Indonesia.png',
    },
    {
      key: 'cloudtype_bmkg',
      label: 'CLOUDTYPE BMKG',
      url: 'https://inderaja.bmkg.go.id/IMAGE/HCAI/CLC/HCAI_CLC_Indonesia.png',
    },
    {
      key: 'sigwx_chart',
      label: 'SIGWX CHART',
      url: sigwxUrl,
    },
    ...BOM_BASE_CHARTS.map((chart) => {
      const code = incrementBomCode(chart.prefix, chart.digits, bomOffset);
      return {
        key: chart.key,
        label: chart.label,
        url: `${chart.baseUrl}${code}${chart.ext}`,
      };
    }),
  ];

  return assets;
}

/**
 * Pisahkan teks TAF/METAR menjadi Barat & Timur berdasarkan daftar kode ICAO.
 */
function splitByIcaoRegion(rawText, icaoBaratList, icaoTimurList) {
  const baratSet = new Set(icaoBaratList.map((s) => s.trim().toUpperCase()).filter(Boolean));
  const timurSet = new Set(icaoTimurList.map((s) => s.trim().toUpperCase()).filter(Boolean));

  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const barat = [];
  const timur = [];

  for (const line of lines) {
    // Cari kode ICAO 4 huruf (mis. WAAA, WATT, WATA) setelah TAF / TAF COR / METAR / SPECI atau di awal baris
    const match = line.match(/\b(W[A-Z]{3})\b/);
    const code = match ? match[1].toUpperCase() : '';
    if (timurSet.has(code)) {
      timur.push(line);
    } else if (baratSet.has(code)) {
      barat.push(line);
    } else if (code.startsWith('WAT') && code !== 'WATT') {
      // Fallback heuristik untuk bandara NTT Timur selain WATT (Kupang)
      timur.push(line);
    } else {
      barat.push(line);
    }
  }

  return {
    barat: barat.join('\n'),
    timur: timur.join('\n'),
  };
}

function normalizeToLines(val) {
  if (Array.isArray(val)) return val.map((v) => String(v || '').trim()).filter(Boolean).join('\n');
  return String(val || '').trim();
}

/**
 * Normalisasi response dari n8n untuk TAF & METAR
 */
function parseN8nTafMetarResponse(data, icaoBaratStr, icaoTimurStr) {
  const payload = Array.isArray(data) ? (data[0] || {}) : (data || {});
  const icaoBaratList = String(icaoBaratStr || '').split(',').filter(Boolean);
  const icaoTimurList = String(icaoTimurStr || '').split(',').filter(Boolean);

  let tafBarat = normalizeToLines(payload.taf_barat ?? payload.tafBarat);
  let tafTimur = normalizeToLines(payload.taf_timur ?? payload.tafTimur);
  let metarBarat = normalizeToLines(payload.metar_barat ?? payload.metarBarat);
  let metarTimur = normalizeToLines(payload.metar_timur ?? payload.metarTimur);

  if (!tafBarat && !tafTimur && (payload.taf || payload.TAF)) {
    const rawTaf = normalizeToLines(payload.taf || payload.TAF);
    const split = splitByIcaoRegion(rawTaf, icaoBaratList, icaoTimurList);
    tafBarat = split.barat;
    tafTimur = split.timur;
  }

  if (!metarBarat && !metarTimur && (payload.metar || payload.METAR)) {
    const rawMetar = normalizeToLines(payload.metar || payload.METAR);
    const split = splitByIcaoRegion(rawMetar, icaoBaratList, icaoTimurList);
    metarBarat = split.barat;
    metarTimur = split.timur;
  }

  const tafTidakAda = Array.isArray(payload.taf_tidak_ada) ? payload.taf_tidak_ada : [];
  const metarTidakAda = Array.isArray(payload.metar_tidak_ada) ? payload.metar_tidak_ada : [];

  return {
    taf_barat: tafBarat,
    taf_timur: tafTimur,
    metar_barat: metarBarat,
    metar_timur: metarTimur,
    taf_tidak_ada: tafTidakAda,
    metar_tidak_ada: metarTidakAda,
  };
}

module.exports = {
  VALID_UTC_HOURS,
  computeValidity,
  formatEnglishDocDate,
  buildFlightAssetUrls,
  parseN8nTafMetarResponse,
};
