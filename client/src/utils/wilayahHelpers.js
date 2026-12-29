import { sanitizeHtml } from './sanitizeHtml';

// NTT Kabupaten/Kota grouped by island
export const nttMap = {
  'P. Timor': ['Kabupaten Kupang', 'Kota Kupang', 'TTS', 'TTU', 'Belu', 'Malaka'],
  'Lainnya': ['Rote Ndao', 'Sabu Raijua'],
  'Flores': ['Manggarai Barat', 'Manggarai', 'Manggarai Timur', 'Ngada', 'Nagekeo', 'Ende', 'Sikka', 'Flores Timur', 'Lembata', 'Alor'],
  'P. Sumba': ['Sumba Timur', 'Sumba Tengah', 'Sumba Barat', 'Sumba Barat Daya']
};

// All 22 kabupaten/kota in display order
export const allKabupaten = [
  ...nttMap['P. Timor'],
  ...nttMap['Lainnya'],
  ...nttMap['Flores'],
  ...nttMap['P. Sumba']
];

// Warning categories for Harian form
export const warningCats = [
  { id: 'waspada', label: 'WASPADA', sublabel: 'Hujan Sedang-Lebat', color: 'yellow', tw: 'yellow-500', bg: 'yellow-50', border: 'yellow-200', text: 'yellow-700' },
  { id: 'siaga', label: 'SIAGA', sublabel: 'Hujan Lebat-Sangat Lebat', color: 'orange', tw: 'orange-500', bg: 'orange-50', border: 'orange-200', text: 'orange-700' },
  { id: 'awas', label: 'AWAS', sublabel: 'Hujan Sangat Lebat-Ekstrem', color: 'red', tw: 'red-500', bg: 'red-50', border: 'red-200', text: 'red-700' },
  { id: 'angin', label: 'ANGIN KENCANG', sublabel: '', color: 'indigo', tw: 'indigo-500', bg: 'indigo-50', border: 'indigo-200', text: 'indigo-700' }
];

// Rain categories (waspada, siaga, awas) - mutually exclusive
export const rainCats = ['waspada', 'siaga', 'awas'];

// Island groups for Mingguan form (7 tabs)
export const islandGroups = [
  { id: 'PTimor', label: 'Pulau Timor', short: 'Timor' },
  { id: 'PRote', label: 'Pulau Rote', short: 'Rote' },
  { id: 'PSabu', label: 'Pulau Sabu', short: 'Sabu' },
  { id: 'PFlores', label: 'Pulau Flores', short: 'Flores' },
  { id: 'PAdsole', label: 'Pulau Adonara, Solor, dan Lembata', short: 'Adsole' },
  { id: 'PAlpan', label: 'Pulau Alor dan Pantar', short: 'Alpan' },
  { id: 'PSumba', label: 'Pulau Sumba', short: 'Sumba' }
];

// Weather options for Mingguan (ordered by weight, lightest to heaviest)
export const weatherOptions = [
  { value: 'Cerah', weight: 1 },
  { value: 'Cerah Berawan', weight: 2 },
  { value: 'Berawan', weight: 3 },
  { value: 'Berawan Tebal', weight: 4 },
  { value: 'Kabut', weight: 5 },
  { value: 'Kabur', weight: 6 },
  { value: 'Hujan Ringan', weight: 7 },
  { value: 'Hujan Sedang', weight: 8 },
  { value: 'Hujan Lebat', weight: 9 },
  { value: 'Hujan Petir', weight: 10 }
];

// Rain intensity options for Mingguan
export const rainOptions = [
  { value: 'Hujan Ringan', weight: 1 },
  { value: 'Hujan Sedang', weight: 2 },
  { value: 'Hujan Lebat', weight: 3 },
  { value: 'Hujan Sangat Lebat', weight: 4 }
];

/**
 * Format aggregated wilayah text from array of kabupaten
 * e.g. ['Kabupaten Kupang', 'Kota Kupang'] -> "Kabupaten Kupang dan Kota Kupang"
 * If all 22 selected -> "Seluruh Kabupaten dan Kota di Wilayah NTT"
 */
export function formatAggregatedWilayah(checkedValues) {
  if (!checkedValues || checkedValues.length === 0) return '-';
  if (checkedValues.length === 22) return 'Seluruh Kabupaten dan Kota di Wilayah NTT';

  // Sort by master order
  const sorted = allKabupaten.filter(kab => checkedValues.includes(kab));
  if (sorted.length === 0) return '-';
  if (sorted.length === 1) return sorted[0];

  const last = sorted[sorted.length - 1];
  const rest = sorted.slice(0, -1);
  return rest.join(', ') + ' dan ' + last;
}

/**
 * Count total checked items for a specific day across all categories
 */
export function countDaySelections(checkboxState, day) {
  const rainCount = rainCats.reduce((sum, cat) => {
    const key = `h${day}_${cat}`;
    return sum + (checkboxState[key]?.length || 0);
  }, 0);

  const windCount = (checkboxState[`h${day}_angin`]?.length || 0);
  return { rainCount, windCount };
}

/**
 * Initialize empty checkbox state for 3 days x 4 categories
 */
export function createEmptyCheckboxState() {
  const state = {};
  for (let day = 1; day <= 3; day++) {
    warningCats.forEach(cat => {
      state[`h${day}_${cat.id}`] = [];
    });
  }
  return state;
}

/**
 * Format date for display (Indonesian locale)
 */
export function formatDateID(dateObj) {
  return dateObj.toLocaleDateString('id-ID', {
    day: 'numeric', month: 'long', year: 'numeric'
  });
}

/**
 * Get the 3 dates for Harian form given a start date
 */
export function getThreeDayDates(startDateStr) {
  const d1 = new Date(startDateStr);
  const d2 = new Date(startDateStr); d2.setDate(d1.getDate() + 1);
  const d3 = new Date(startDateStr); d3.setDate(d1.getDate() + 2);
  return [d1, d2, d3];
}

/**
 * Get periode labels for Mingguan form
 * Periode 1: day 1-4, Periode 2: day 5-7
 */
export function getWeeklyPeriods(startDateStr) {
  const d1 = new Date(startDateStr);
  const d2 = new Date(startDateStr); d2.setDate(d1.getDate() + 3);
  const d3 = new Date(startDateStr); d3.setDate(d1.getDate() + 4);
  const d4 = new Date(startDateStr); d4.setDate(d1.getDate() + 6);

  return {
    p1: { start: d1, end: d2, label: `${formatDateID(d1)} - ${formatDateID(d2)}` },
    p2: { start: d3, end: d4, label: `${formatDateID(d3)} - ${formatDateID(d4)}` }
  };
}

/**
 * Build save payload for Harian from React state
 */
export function buildDailySavePayload({ date, forecaster, nip, checkboxState, dinamikaPoints, himbauanPoints }) {
  const payload = {
    ID_Tanggal: date,
    Forecaster: forecaster,
    NIP: nip || '',
    StatusQC: 'NEED QC',
    StatusKirimSosmed: 'Belum Terkirim',
    RawCheckboxes: checkboxState,
    Dinamika_Atmosfer: dinamikaPoints.map(p => p.html).join('|||'),
    Himbauan: himbauanPoints.map(p => p.html).join('|||'),
  };

  // Aggregate wilayah text per day/category
  for (let day = 1; day <= 3; day++) {
    warningCats.forEach(cat => {
      const key = `h${day}_${cat.id}`;
      const fieldMap = { 1: 'Day1', 2: 'Day2', 3: 'Day3' };
      const catMap = { waspada: 'Waspada', siaga: 'Siaga', awas: 'Awas', angin: 'Angin' };
      payload[`${fieldMap[day]}_${catMap[cat.id]}`] = formatAggregatedWilayah(checkboxState[key] || []);
    });
  }

  return payload;
}

/**
 * Parse recalled data back into React state
 * data is array format from backend: [tgl_id, forecaster, dinamika, himbauan, d1w, d1s, d1a, d1an, ...]
 */
export function parseRecalledDailyData(data) {
  const rawCheckboxes = typeof data[19] === 'string' ? JSON.parse(data[19]) : (data[19] || {});

  // If raw checkboxes exist, use them directly (preserves exact selections)
  const checkboxState = Object.keys(rawCheckboxes).length > 0
    ? rawCheckboxes
    : createEmptyCheckboxState();

  // Parse narrative points (joined by |||)
  const dinamikaRaw = data[2] || '';
  const himbauanRaw = data[3] || '';

  const dinamikaPoints = dinamikaRaw
    ? dinamikaRaw.split('|||').map((html, i) => ({ id: `d_${Date.now()}_${i}`, html: sanitizeHtml(html) }))
    : [];

  const himbauanPoints = himbauanRaw
    ? himbauanRaw.split('|||').map((html, i) => ({ id: `h_${Date.now()}_${i}`, html: sanitizeHtml(html) }))
    : [];

  return {
    date: data[0],
    forecaster: data[1],
    checkboxState,
    dinamikaPoints,
    himbauanPoints,
    statusQC: data[17] || 'NEED QC',
    statusSosmed: data[18] || 'Belum Terkirim',
    nip: data[20] || ''
  };
}

const PANTAUAN_TEXT_FIELDS = ['musim', 'regional', 'kelembaban', 'suhuLautText', 'tekananText', 'generalText'];

function cleanPantauanData(data) {
  if (!data) return null;
  const next = { ...data };
  PANTAUAN_TEXT_FIELDS.forEach((f) => { if (typeof next[f] === 'string') next[f] = sanitizeHtml(next[f]); });
  if (Array.isArray(next.sigWeather)) next.sigWeather = next.sigWeather.map(sanitizeHtml);
  return next;
}

/**
 * Parse recalled weekly data back into React state
 */
export function parseRecalledWeeklyData(data) {
  let weatherData = {};
  islandGroups.forEach(g => { weatherData[g.id] = { p1: {}, p2: {} }; });

  let parsedJson = null;
  try {
    const jsonStr = data[20]; // raw_json
    if (jsonStr) parsedJson = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
  } catch (e) {
    console.warn('Failed to parse raw_json (weekly)', e);
  }

  if (parsedJson && parsedJson.weatherData) {
    weatherData = parsedJson.weatherData;
  }

  const tDinamika = (data[2] || '').split('|||').filter(Boolean);
  const tPeringatan = (data[3] || '').split('|||').filter(Boolean);

  const pantauanPoints = tDinamika.map((html, i) => ({ id: `p_${Date.now()}_${i}`, html }));
  const peringatanPoints = tPeringatan.map((html, i) => ({ id: `w_${Date.now()}_${i}`, html: sanitizeHtml(html) }));

  return {
    date: data[0],
    forecaster: data[1],
    weatherData,
    pantauanPoints,
    peringatanPoints,
    pantauanData: cleanPantauanData(parsedJson?.pantauanData),
    statusQC: data[18] || 'NEED QC',
    statusSosmed: data[19] || 'Belum Terkirim',
    nip: data[21] || ''
  };
}

export const initPantauanData = {
  musim: '',
  regional: '',
  kelembaban: '',
  suhuLaut: { min: '', max: '', anomaliMin: '', anomaliMax: '' },
  suhuLautMode: 'parameter',
  suhuLautText: '',
  tekanan: { 
    indoMin: '', indoMax: '', 
    asiaMin: '', asiaMax: '', 
    ausMin: '', ausMax: '' 
  },
  tekananMode: 'parameter',
  tekananText: '',
  general: { 
    cuacaA: '-', cuacaB: '-', 
    potensiA: '-', potensiB: '-', 
    potensiOn: false,
    petir: false,
    angin: false,
    lokasi: '', 
    suhuMin: '', suhuMax: '', 
    lembapMin: '', lembapMax: '' 
  },
  generalMode: 'parameter',
  generalText: '',
  sigWeather: []
};
