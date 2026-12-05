const VALID_UTC_HOURS = ['00', '03', '06', '21'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function normalizeJamUtc(val) {
  const s = String(val || '').trim();
  if (VALID_UTC_HOURS.includes(s)) return s;
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) return s;
  if (/^([01]\d|2[0-3])$/.test(s)) return s;
  return '00';
}

function parseJamUtcParts(jamUtc) {
  const s = String(jamUtc || '').trim();
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) {
    const [h, m] = s.split(':').map(Number);
    return { hour: h, minute: m };
  }
  const h = parseInt(s, 10);
  if (Number.isNaN(h)) return { hour: NaN, minute: 0 };
  return { hour: h, minute: 0 };
}

function resolveChartSlotHour(jamUtc) {
  const normalized = normalizeJamUtc(jamUtc);
  if (VALID_UTC_HOURS.includes(normalized)) return normalized;
  const { hour } = parseJamUtcParts(normalized);
  if (hour >= 2 && hour < 5) return '03';
  if (hour >= 5 && hour < 15) return '06';
  if (hour >= 15 && hour < 23) return '21';
  return '00';
}

/**
 * Hitung validitas Departure (+3 jam) dan Arrival (+1 s/d +4 jam)
 */
function computeValidity(jamUtc) {
  const { hour, minute } = parseJamUtcParts(jamUtc);
  if (Number.isNaN(hour)) {
    return { validDeparture: '-', validArrival: '-' };
  }
  const mm = pad2(minute);
  const depStart = pad2(hour);
  const depEnd = pad2((hour + 3) % 24);
  const arrStart = pad2((hour + 1) % 24);
  const arrEnd = pad2((hour + 4) % 24);

  return {
    validDeparture: `${depStart}.${mm} UTC TO ${depEnd}.${mm} UTC`,
    validArrival: `${arrStart}.${mm} UTC TO ${arrEnd}.${mm} UTC`,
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

const DEFAULT_ASSET_CONFIGS = [
  {
    key: 'himawari_eh',
    label: 'HIMAWARI-9 EH',
    mode: 'static',
    urlTemplate: 'https://inderaja.bmkg.go.id/IMAGE/HIMA/H08_EH_Indonesia.png',
    enabled: true,
  },
  {
    key: 'cloudtype_bmkg',
    label: 'CLOUDTYPE BMKG',
    mode: 'static',
    urlTemplate: 'https://inderaja.bmkg.go.id/IMAGE/HCAI/CLC/HCAI_CLC_Indonesia.png',
    enabled: true,
  },
  {
    key: 'sigwx_chart',
    label: 'SIGWX CHART',
    mode: 'sigwx_bmkg',
    urlTemplate: 'https://web-aviation.bmkg.go.id/storage/photos/2/sigwx_{DATE}{HOUR}00.jpeg',
    enabled: true,
  },
  ...BOM_BASE_CHARTS.map((c) => ({
    key: c.key,
    label: c.label,
    mode: 'bom_increment',
    baseUrl: c.baseUrl,
    prefix: c.prefix,
    digits: c.digits,
    ext: c.ext,
    incrementHours: ['03', '06'],
    enabled: true,
  })),
];

function applyDateTokens(template, dateStr, jamUtc) {
  const [yyyy = '', mm = '', dd = ''] = String(dateStr || '').split('-');
  const yyyymmdd = `${yyyy}${mm}${dd}`;
  return String(template || '')
    .replace(/\{YYYYMMDD\}/g, yyyymmdd)
    .replace(/\{YYYY\}/g, yyyy)
    .replace(/\{MM\}/g, mm)
    .replace(/\{DD\}/g, dd)
    .replace(/\{HH\}/g, jamUtc);
}

/**
 * Bangun URL asset berdasarkan tanggal (YYYY-MM-DD), jam UTC ('00'|'03'|'06'|'21'),
 * dan konfigurasi asset dari Admin (atau DEFAULT_ASSET_CONFIGS).
 * Aturan:
 * - sigwx_bmkg: jam 03 -> pakai 06; jam 21 -> pakai 00 hari berikutnya
 * - bom_increment: jika jam termasuk incrementHours (default 03, 06), angka link +1
 */
function buildFlightAssetUrls(dateStr, jamUtc, customConfigs = null) {
  const jam = resolveChartSlotHour(jamUtc);
  const { hour } = parseJamUtcParts(normalizeJamUtc(jamUtc));
  const rawHourStr = Number.isNaN(hour) ? jam : pad2(hour);
  const configs = Array.isArray(customConfigs) && customConfigs.length > 0
    ? customConfigs
    : DEFAULT_ASSET_CONFIGS;

  let sigwxDateCompact = addDaysToCompactDate(dateStr, 0);
  let sigwxHour = jam;
  if (jam === '03') {
    sigwxHour = '06';
  } else if (jam === '21') {
    sigwxDateCompact = addDaysToCompactDate(dateStr, 1);
    sigwxHour = '00';
  }

  return configs
    .filter((cfg) => cfg && cfg.enabled !== false)
    .map((cfg) => {
      let url = '';
      if (cfg.mode === 'sigwx_bmkg') {
        const tpl = cfg.urlTemplate || 'https://web-aviation.bmkg.go.id/storage/photos/2/sigwx_{DATE}{HOUR}00.jpeg';
        url = tpl.replace(/\{DATE\}/g, sigwxDateCompact).replace(/\{HOUR\}/g, sigwxHour);
        url = applyDateTokens(url, dateStr, sigwxHour);
      } else if (cfg.mode === 'bom_increment') {
        const incHours = Array.isArray(cfg.incrementHours) && cfg.incrementHours.length > 0
          ? cfg.incrementHours
          : ['03', '06'];
        const bomOffset = incHours.includes(jam) ? 1 : 0;
        const code = incrementBomCode(cfg.prefix || '', cfg.digits || '0', bomOffset);
        url = `${cfg.baseUrl || ''}${code}${cfg.ext || '.png'}`;
      } else {
        url = applyDateTokens(cfg.urlTemplate || cfg.url || '', dateStr, rawHourStr);
      }

      return {
        key: cfg.key,
        label: cfg.label,
        url,
      };
    });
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
  DEFAULT_ASSET_CONFIGS,
  normalizeJamUtc,
  computeValidity,
  formatEnglishDocDate,
  buildFlightAssetUrls,
  parseN8nTafMetarResponse,
};
