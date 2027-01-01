/**
 * Enriches raw form data with computed/derived variables (date ranges,
 * kab/kota counts per level/day, parsed lists) and image assets before
 * passing into EJS templates.
 */

const fs = require('fs');
const path = require('path');
const INFOGRAPHIC_CONTACT = require('../config/infographicContact');
const { INTENSITAS: LEWOTOBI_INTENSITAS } = require('../config/lewotobi');
const { buildLewotobiMap } = require('./lewotobiMapSvg');
const { TINGKAT: SIARAN_TINGKAT, LAYANAN: SIARAN_LAYANAN } = require('../config/siaranPers');
const { htmlToLines, plainText, periodeLabel, tanggalPanjang } = require('./siaranPersText');
const {
  parsePgOrJsonArray,
  cleanNarrativeLine,
  formatPantauanFromData,
  describeIslandPeriod,
} = require('./mingguanFormat');
const { flattenNarrative } = require('./security');

const BULAN_INDO = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

function parseDateSafe(tglId) {
  if (tglId instanceof Date) {
    return Number.isNaN(tglId.getTime())
      ? null
      : new Date(tglId.getFullYear(), tglId.getMonth(), tglId.getDate());
  }
  if (!tglId || typeof tglId !== 'string') return null;
  const match = tglId.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function addDays(date, days) {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

function toIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatIndoDate(date) {
  return `${date.getDate()} ${BULAN_INDO[date.getMonth()]} ${date.getFullYear()}`;
}

function formatIndoRange(startDate, endDate, uppercaseMonth = true) {
  const m1 = BULAN_INDO[startDate.getMonth()];
  const m2 = BULAN_INDO[endDate.getMonth()];
  const formatM = (m) => (uppercaseMonth ? m.toUpperCase() : m);

  if (startDate.getFullYear() === endDate.getFullYear()) {
    if (startDate.getMonth() === endDate.getMonth()) {
      return `${startDate.getDate()} - ${endDate.getDate()} ${formatM(m1)} ${startDate.getFullYear()}`;
    }
    return `${startDate.getDate()} ${formatM(m1)} - ${endDate.getDate()} ${formatM(m2)} ${startDate.getFullYear()}`;
  }
  return `${startDate.getDate()} ${formatM(m1)} ${startDate.getFullYear()} - ${endDate.getDate()} ${formatM(m2)} ${endDate.getFullYear()}`;
}

// Master 22 kabupaten/kota NTT, urutan sama dengan client/src/utils/wilayahHelpers.js (allKabupaten).
const NTT_KABUPATEN = [
  'Kabupaten Kupang', 'Kota Kupang', 'TTS', 'TTU', 'Belu', 'Malaka',
  'Rote Ndao', 'Sabu Raijua',
  'Manggarai Barat', 'Manggarai', 'Manggarai Timur', 'Ngada', 'Nagekeo', 'Ende', 'Sikka',
  'Flores Timur', 'Lembata', 'Alor',
  'Sumba Timur', 'Sumba Tengah', 'Sumba Barat', 'Sumba Barat Daya',
];
const SELURUH_NTT_TEXT = 'Seluruh Kabupaten dan Kota di Wilayah NTT';
const SHORT_NAMES = { 'Kabupaten Kupang': 'Kab. Kupang' };

// Definisi level peringatan (konten tetap infografis PD3; sumber: contoh infografis Humas Stamet El Tari).
const LEVEL_DEFS = {
  waspada: {
    id: 'waspada', label: 'WASPADA', sublabel: 'Hujan Sedang', threshold: '20-50 mm/hari',
    dampak: 'Potensi dampak bencana hidrometeorologi berupa: genangan, luapan air sungai, dan longsor yang dapat mengganggu aktivitas masyarakat.',
  },
  siaga: {
    id: 'siaga', label: 'SIAGA', sublabel: 'Hujan Lebat', threshold: '50-100 mm/hari',
    dampak: 'Potensi dampak bencana hidrometeorologi berupa: banjir, banjir bandang, dan longsor yang berdampak signifikan terhadap aktivitas masyarakat, layanan publik dan infrastruktur.',
  },
  awas: {
    id: 'awas', label: 'AWAS', sublabel: 'Hujan Sangat Lebat-Ekstrem', threshold: '>100 mm/hari',
    dampak: 'Potensi dampak bencana hidrometeorologi meluas berupa: banjir, banjir bandang, dan longsor yang menyebabkan terhentinya layanan publik, kerusakan signifikan infrastruktur, serta berisiko terhadap keselamatan.',
  },
  angin: {
    id: 'angin', label: 'PERINGATAN ANGIN KENCANG', sublabel: '', threshold: '>30 km/jam',
    dampak: '',
  },
};
const LEVEL_ORDER = ['waspada', 'siaga', 'awas', 'angin'];
const RAIN_LEVELS = ['waspada', 'siaga', 'awas'];

const HARI_INDO = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function sortByMaster(list) {
  const known = NTT_KABUPATEN.filter((k) => list.includes(k));
  const unknown = list.filter((k) => !NTT_KABUPATEN.includes(k));
  return [...known, ...unknown];
}

// Fallback untuk data lama tanpa raw_checkboxes: teks agregat "A, B dan C" / "Seluruh ... NTT".
function splitRegions(value) {
  if (!value || typeof value !== 'string') return [];
  const trimmed = value.trim();
  if (!trimmed || trimmed === '-') return [];
  if (trimmed.toLowerCase().startsWith('seluruh')) return [...NTT_KABUPATEN];
  return trimmed
    .split(/,|\s+dan\s+/i)
    .map((item) => item.trim())
    .filter((item) => item && item !== '-');
}

function parseRawCheckboxes(raw) {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try { return JSON.parse(raw); } catch { return null; }
  }
  return typeof raw === 'object' ? raw : null;
}

function joinIndo(items) {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(', ')} dan ${items[items.length - 1]}`;
}

function buildLevel(levelId, list) {
  const sorted = sortByMaster(Array.from(new Set(list.filter((v) => typeof v === 'string' && v.trim()).map((v) => v.trim()))));
  const shortList = sorted.map((k) => SHORT_NAMES[k] || k);
  const isAll = sorted.length === NTT_KABUPATEN.length;
  return {
    ...LEVEL_DEFS[levelId],
    list: sorted,
    short_list: shortList,
    count: sorted.length,
    active: sorted.length > 0,
    is_all: isAll,
    text: isAll ? SELURUH_NTT_TEXT : joinIndo(shortList),
  };
}

function stripHtml(value) {
  return String(value)
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>?/gm, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function splitNarrativePoints(value) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.map(stripHtml).filter(Boolean);
  }
  if (typeof value !== 'string') return [];
  return value
    .split('|||')
    .map(stripHtml)
    .filter(Boolean);
}

// ---------------------------------------------------------------------------
// Slide "Ringkasan 1 Halaman" (PD3 satu gambar, permintaan pimpinan 2026-12-20)
// ---------------------------------------------------------------------------
const RINGKAS_BERLAKU_TEXT = 'Berlaku pukul 08.00 WITA – 08.00 WITA hari berikutnya';
const RINGKAS_EXCEPT_MIN = 13; // ≥ 13 kab/kota (sisa ≤ 9) → tulis "Seluruh NTT kecuali …" agar sel tetap terbaca
const IMBAUAN_TILES = {
  payung: 'Tetap waspada terhadap potensi hujan sedang',
  payung_lebat: 'Tetap waspada terhadap potensi hujan lebat',
  petir: 'Hindari ruang terbuka saat terjadi kilat/petir',
  pohon: 'Waspadai pohon tumbang dan benda mudah tertiup angin',
  banjir: 'Waspadai banjir, genangan, dan longsor di wilayah rawan',
  listrik: 'Amankan peralatan listrik dari gangguan cuaca',
  pantau: 'Pantau terus informasi cuaca terkini dari BMKG',
  aplikasi: 'Unduh aplikasi InfoBMKG untuk peringatan dini terbaru',
};
// Versi singkat untuk ikon di slide "Lengkap 1 Halaman" (teks himbauan lengkap sudah ada di sebelahnya).
const IMBAUAN_LABELS = {
  payung: 'Siapkan payung',
  petir: 'Hindari ruang terbuka',
  pohon: 'Waspada pohon tumbang',
  banjir: 'Waspada banjir & longsor',
  listrik: 'Amankan alat listrik',
  pantau: 'Pantau info BMKG',
  aplikasi: 'Unduh InfoBMKG',
};

function ringkasCell(lv) {
  if (!lv.active) return { mode: 'none', text: '', count: 0, is_all: false };
  if (lv.is_all) return { mode: 'all', text: SELURUH_NTT_TEXT, count: lv.count, is_all: true };
  const allKnown = lv.list.every((k) => NTT_KABUPATEN.includes(k));
  if (lv.count >= RINGKAS_EXCEPT_MIN && allKnown) {
    const rest = NTT_KABUPATEN.filter((k) => !lv.list.includes(k)).map((k) => SHORT_NAMES[k] || k);
    return { mode: 'except', text: `Seluruh Kab/Kota di NTT kecuali ${joinIndo(rest)}`, count: lv.count, is_all: false };
  }
  return { mode: 'full', text: lv.text, count: lv.count, is_all: false };
}

function buildRingkas(days, dinamikaList, himbauanList, rules) {
  const rows = LEVEL_ORDER.map((levelId) => {
    const cells = days.map((d) => ringkasCell(d.levels[levelId]));
    const maxLen = cells.reduce((m, c) => Math.max(m, c.text.length), 0);
    return {
      id: levelId,
      label: levelId === 'angin' ? 'ANGIN KENCANG' : LEVEL_DEFS[levelId].label,
      sublabel: levelId === 'angin' ? '' : LEVEL_DEFS[levelId].sublabel,
      collapsed: cells.every((c) => c.mode === 'none'),
      max_len: maxLen,
      cells,
    };
  });

  const anyLevel = (ids) => days.some((d) => ids.some((id) => d.levels[id].active));
  const anyRain = anyLevel(RAIN_LEVELS);
  const heavyRain = anyLevel(['siaga', 'awas']);
  const angin = anyLevel(['angin']);
  const petirText = /\b(petir|kilat|guntur|thunderstorm)\b/i.test([...dinamikaList, ...himbauanList].join(' '));
  const tileIds = [];
  if (anyRain) tileIds.push('payung');
  if (anyRain && (heavyRain || petirText)) tileIds.push('petir');
  if (angin) tileIds.push('pohon');
  if (anyRain) tileIds.push('banjir');
  if (anyRain || angin) tileIds.push('listrik');
  if (!tileIds.length) tileIds.push('pantau', 'aplikasi');

  const ruleById = Object.fromEntries((rules || []).map((r) => [r.id, r]));
  const pemicu = [];
  matchPhenomena(dinamikaList, rules).forEach((entry) => {
    entry.matches.forEach((id) => {
      // Label ringkas: singkatan dalam kurung ("… (MJO)" → MJO), atau bagian sebelum " / ", tanpa kata "Gelombang".
      const full = String(ruleById[id]?.label || id);
      const acr = full.match(/\(([^)]+)\)/);
      const label = (acr ? acr[1] : full.split(' / ')[0]).replace(/^Gelombang\s+/i, '').trim();
      if (label && !pemicu.includes(label)) pemicu.push(label);
    });
  });

  return {
    rows,
    active_rows: rows.filter((r) => !r.collapsed).length,
    collapsed_rows: rows.filter((r) => r.collapsed).map((r) => r.label),
    imbauan_tiles: tileIds.map((id) => ({ id, text: IMBAUAN_TILES[id === 'payung' && heavyRain ? 'payung_lebat' : id], label: IMBAUAN_LABELS[id] })),
    pemicu,
    berlaku_text: RINGKAS_BERLAKU_TEXT,
  };
}

// ---------- Peta Harian PD3 (1 slide per hari, peta NTT) ----------
// Geometri dari utils/nttMapSvg.js (GeoJSON BPS); di sini hanya pewarnaan & daftar per hari.
const PETA_RAIN_PRIORITY = ['awas', 'siaga', 'waspada'];
const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function buildPetaHarian(days, dates) {
  let geo = null;
  try { geo = require('./nttMapSvg').getNttMapGeometry(); } catch (err) { geo = null; }
  const shortDate = (d) => `${d.getDate()} ${BULAN_PENDEK[d.getMonth()]} ${d.getFullYear()}`;
  const summaryOf = (day) => {
    const parts = [...PETA_RAIN_PRIORITY, 'angin']
      .filter((id) => day.levels[id].active)
      .map((id) => ({ id, label: id === 'angin' ? 'Angin' : LEVEL_DEFS[id].label.charAt(0) + LEVEL_DEFS[id].label.slice(1).toLowerCase(), count: day.levels[id].count }));
    return parts;
  };

  const outDays = days.map((day, idx) => {
    const start = dates[idx];
    const end = addDays(start, 1);
    const levelOf = (name) => PETA_RAIN_PRIORITY.find((id) => day.levels[id].list.includes(name)) || null;
    const regions = geo ? geo.regions.map((r) => {
      const level = levelOf(r.id);
      const angin = day.levels.angin.list.includes(r.id);
      // Urutan sama dengan peta_harian.regions (geometri bersama). Kota Kupang terlalu kecil: labelnya hanya di inset.
      return { id: r.id, level, angin, show_label: !!(level || angin) && r.id !== 'Kota Kupang' };
    }) : [];
    const lists = [...PETA_RAIN_PRIORITY, 'angin'].map((id) => {
      const lv = day.levels[id];
      return {
        id,
        label: id === 'angin' ? 'ANGIN KENCANG' : lv.label,
        sublabel: lv.sublabel,
        count: lv.count,
        names: lv.short_list,
        text: ringkasCell(lv).text,
        is_all: lv.is_all,
        active: lv.active,
      };
    });
    const insetLevel = (name) => ({ level: levelOf(name), angin: day.levels.angin.list.includes(name) });
    return {
      index: day.index,
      hari: day.hari,
      label: day.label,
      label_upper: day.label_upper,
      short_label: `${start.getDate()} ${BULAN_PENDEK[start.getMonth()]}`,
      berlaku_text: `Berlaku ${shortDate(start)} pukul 08.00 WITA s/d ${shortDate(end)} pukul 08.00 WITA`,
      has_warning: day.has_warning,
      affected_count: day.affected_count,
      regions,
      inset: geo ? geo.inset.regions.map((r) => ({ id: r.id, ...insetLevel(r.id) })) : [],
      lists,
      summary: summaryOf(day),
    };
  });

  return {
    ready: !!geo,
    viewBox: geo ? geo.viewBox : '0 0 960 528',
    width: geo ? geo.width : 960,
    height: geo ? geo.height : 528,
    regions: geo ? geo.regions.map((r) => ({ id: r.id, d: r.d, label: r.label })) : [],
    inset: geo ? { viewBox: geo.inset.viewBox, width: geo.inset.width, height: geo.inset.height, focus: geo.inset.focus, regions: geo.inset.regions } : null,
    attribution: geo ? geo.attribution : '',
    days: outDays,
  };
}

function computeHarian(data, options = {}) {
  const baseDate = parseDateSafe(data.tgl_id) || new Date();
  const dates = [baseDate, addDays(baseDate, 1), addDays(baseDate, 2)];
  const raw = parseRawCheckboxes(data.raw_checkboxes);
  const source = raw ? 'raw_checkboxes' : 'text_fallback';

  // Olahan utama: diambil dari input mentah form (raw_checkboxes h{hari}_{level}),
  // bukan dari teks agregat kolom dayN_* (teks itu hanya fallback untuk data lama).
  const readLevel = (dayNum, levelId) => {
    if (raw) return Array.isArray(raw[`h${dayNum}_${levelId}`]) ? raw[`h${dayNum}_${levelId}`] : [];
    return splitRegions(data[`day${dayNum}_${levelId}`]);
  };

  const days = dates.map((date, idx) => {
    const dayNum = idx + 1;
    const levels = {};
    LEVEL_ORDER.forEach((levelId) => { levels[levelId] = buildLevel(levelId, readLevel(dayNum, levelId)); });
    const maxRain = [...RAIN_LEVELS].reverse().find((id) => levels[id].active) || null;
    const affected = new Set(LEVEL_ORDER.flatMap((id) => levels[id].list));
    return {
      index: dayNum,
      tgl: toIsoDate(date),
      hari: HARI_INDO[date.getDay()],
      label: formatIndoDate(date),
      label_upper: formatIndoDate(date).toUpperCase(),
      levels,
      max_rain_level: maxRain,
      has_warning: affected.size > 0,
      affected_count: affected.size,
    };
  });

  const legacyStats = (day) => ({
    waspada_list: day.levels.waspada.list,
    siaga_list: day.levels.siaga.list,
    awas_list: day.levels.awas.list,
    angin_list: day.levels.angin.list,
    waspada_count: day.levels.waspada.count,
    siaga_count: day.levels.siaga.count,
    awas_count: day.levels.awas.count,
    angin_count: day.levels.angin.count,
    total_count: day.levels.waspada.count + day.levels.siaga.count + day.levels.awas.count + day.levels.angin.count,
    affected_count: day.affected_count,
  });
  const [day1, day2, day3] = days.map(legacyStats);
  const sum = (key) => day1[key] + day2[key] + day3[key];
  const dinamikaList = splitNarrativePoints(data.dinamika_atmosfer);
  const himbauanList = splitNarrativePoints(data.himbauan);
  const phenRules = Array.isArray(options.phenomenonRules) ? options.phenomenonRules : [];

  return {
    source,
    periode_label: formatIndoRange(dates[0], dates[2], true),
    periode_label_title: formatIndoRange(dates[0], dates[2], false),
    hari_1_tgl: days[0].tgl,
    hari_2_tgl: days[1].tgl,
    hari_3_tgl: days[2].tgl,
    hari_1_label: days[0].label,
    hari_2_label: days[1].label,
    hari_3_label: days[2].label,
    days,
    level_defs: LEVEL_DEFS,
    level_order: LEVEL_ORDER,
    dinamika_list: dinamikaList,
    dinamika_pages: buildDinamikaPages(
      dinamikaList,
      Array.isArray(options.phenomenonRules) ? options.phenomenonRules : [],
      options.phenomenonImages && typeof options.phenomenonImages === 'object' ? options.phenomenonImages : {},
      DINAMIKA_LAYOUT_HARIAN,
    ),
    himbauan_list: himbauanList,
    ringkas: buildRingkas(days, dinamikaList, himbauanList, phenRules),
    peta_harian: buildPetaHarian(days, dates),
    any_warning: days.some((d) => d.has_warning),
    stats: {
      day1,
      day2,
      day3,
      total_waspada: sum('waspada_count'),
      total_siaga: sum('siaga_count'),
      total_awas: sum('awas_count'),
      total_angin: sum('angin_count'),
      total_all: sum('total_count'),
    },
  };
}

// ---------------------------------------------------------------------------
// Prospek Cuaca Mingguan
// ---------------------------------------------------------------------------
const MINGGUAN_ISLANDS = [
  { id: 'PTimor', col: 'timor', label: 'P. Timor', label_long: 'Pulau Timor' },
  { id: 'PRote', col: 'rote', label: 'P. Rote', label_long: 'Pulau Rote' },
  { id: 'PSabu', col: 'sabu', label: 'P. Sabu', label_long: 'Pulau Sabu' },
  { id: 'PSumba', col: 'sumba', label: 'P. Sumba', label_long: 'Pulau Sumba' },
  { id: 'PFlores', col: 'flores', label: 'P. Flores', label_long: 'Pulau Flores' },
  { id: 'PAdsole', col: 'adsole', label: 'P. Adonara, Solor, dan Lembata', label_long: 'Pulau Adonara, Pulau Solor, dan Pulau Lembata' },
  { id: 'PAlpan', col: 'alpan', label: 'P. Alor dan Pantar', label_long: 'Pulau Alor dan Pulau Pantar' },
];

// Kelas intensitas hujan (catatan & keterangan pada PDF Prospek Mingguan).
const CATATAN_HUJAN = [
  { label: 'Hujan Ringan', jam: '1,0 – 5,0 mm/jam', hari: '0,5 – 20 mm/hari' },
  { label: 'Hujan Sedang', jam: '5,0 – 10,0 mm/jam', hari: '20 – 50 mm/hari' },
  { label: 'Hujan Lebat', jam: '10 – 20 mm/jam', hari: '50 – 100 mm/hari' },
  { label: 'Hujan Sangat Lebat', jam: '> 20 mm/jam', hari: '100 – 150 mm/hari' },
  { label: 'Hujan Ekstrem', jam: '> 50 mm/jam', hari: '> 150 mm/hari' },
];

// Estimasi tata letak slide Dinamika (1080×1350, area isi ±940 px).
const DINAMIKA_LAYOUT = {
  maxPages: 5,
  capacity: 930,
  charsPerLine: 62,
  lineHeight: 44,
  itemGap: 40,
  imageBlock: 390,
};

// Harian: poin berada di kartu putih (top 268, bottom 112) di bawah judul besar → area lebih sempit.
const DINAMIKA_LAYOUT_HARIAN = {
  ...DINAMIKA_LAYOUT,
  capacity: 820,
  charsPerLine: 56,
};

function parseJsonObject(value) {
  if (!value) return {};
  if (typeof value === 'object') return value;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function cleanPoint(text) {
  return stripHtml(String(text || '').replace(/<br\s*\/?>/gi, '\n'));
}

function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Pola kata utuh (huruf/angka sebelum & sesudah kata kunci tidak boleh menempel), mis. "siklon"
// tidak cocok dengan "siklonik". Spasi di kata kunci boleh berupa spasi/tanda hubung apa pun.
function phraseRegex(phrase) {
  const body = String(phrase || '')
    .trim()
    .toLowerCase()
    .split(/[\s-]+/)
    .filter(Boolean)
    .map(escapeRegExp)
    .join('[\\s-]+');
  if (!body) return null;
  return new RegExp(`(^|[^\\p{L}\\p{N}])${body}(?=$|[^\\p{L}\\p{N}])`, 'giu');
}

/** Apakah teks menyebut fenomena: frasa pengecualian dibuang dulu, lalu kata kunci dicari sebagai kata utuh. */
function ruleMatchesText(rule, text) {
  if (!rule || rule.enabled === false) return false;
  let lower = String(text || '').toLowerCase();
  (rule.excludeKeywords || []).forEach((ex) => {
    const re = phraseRegex(ex);
    if (re) lower = lower.replace(re, '$1 ');
  });
  return (rule.keywords || []).some((kw) => {
    const re = phraseRegex(kw);
    return re ? re.test(lower) : false;
  });
}

/**
 * Cocokkan setiap poin dinamika dengan aturan fenomena (urutan aturan = prioritas).
 * Hasil: [{ text, matches: [ruleId, ...] }]
 */
function matchPhenomena(points, rules = []) {
  return (points || []).map((text) => {
    const matches = (rules || []).filter((rule) => ruleMatchesText(rule, text)).map((rule) => rule.id);
    return { text, matches };
  });
}

function estimateItemHeight(text, withImage, layout = DINAMIKA_LAYOUT) {
  const lines = Math.max(1, Math.ceil(String(text || '').length / layout.charsPerLine));
  return lines * layout.lineHeight + layout.itemGap + (withImage ? layout.imageBlock : 0);
}

/**
 * Bagi poin dinamika ke halaman (maks. 5 slide). Gambar fenomena dipasang pada poin pertama
 * yang menyebut fenomena tersebut (gambar yang sama tidak diulang).
 * images: { [ruleId]: url } — hanya fenomena yang gambarnya tersedia.
 */
function buildDinamikaPages(points, rules = [], images = {}, layout = DINAMIKA_LAYOUT) {
  const ruleById = Object.fromEntries((rules || []).map((r) => [r.id, r]));
  const usedImages = new Set();
  const items = matchPhenomena(points, rules).map((entry, idx) => {
    const ruleId = entry.matches.find((id) => images[id] && !usedImages.has(id));
    let phenomenon = null;
    if (ruleId) {
      usedImages.add(ruleId);
      phenomenon = { id: ruleId, label: ruleById[ruleId]?.label || ruleId, image_url: images[ruleId] };
    }
    return { no: idx + 1, text: entry.text, phenomena_ids: entry.matches, phenomenon };
  });

  const pages = [];
  let current = [];
  let used = 0;
  items.forEach((item) => {
    const h = estimateItemHeight(item.text, Boolean(item.phenomenon), layout);
    if (current.length && used + h > layout.capacity) {
      pages.push(current);
      current = [];
      used = 0;
    }
    current.push(item);
    used += h;
  });
  if (current.length) pages.push(current);

  // Lebih dari 5 halaman: halaman ke-5 menampung sisanya dalam mode ringkas tanpa gambar.
  if (pages.length > layout.maxPages) {
    const head = pages.slice(0, layout.maxPages - 1);
    const rest = pages.slice(layout.maxPages - 1).flat()
      .map((item) => ({ ...item, phenomenon: null }));
    pages.length = 0;
    pages.push(...head, rest);
  }

  const total = pages.length;
  return pages.map((pageItems, i) => {
    const textLen = pageItems.reduce((sum, it) => sum + it.text.length, 0);
    const images_count = pageItems.filter((it) => it.phenomenon).length;
    const load = pageItems.reduce((sum, it) => sum + estimateItemHeight(it.text, Boolean(it.phenomenon), layout), 0);
    return {
      index: i + 1,
      total,
      items: pageItems,
      images_count,
      text_length: textLen,
      compact: load > layout.capacity,
      // Tinggi teks ~ kuadrat ukuran font → skala = akar(kapasitas/beban). Template: font dasar × font_scale.
      font_scale: load > layout.capacity ? Math.max(0.55, Math.round(Math.sqrt(layout.capacity / load) * 100) / 100) : 1,
    };
  });
}

function computeMingguan(data, options = {}) {
  const baseDate = parseDateSafe(data.tgl_id) || new Date();
  const endDate = addDays(baseDate, 6);
  const raw = parseJsonObject(data.raw_json);
  const weatherData = parseJsonObject(raw.weatherData);
  const hasRaw = Object.keys(weatherData).length > 0;

  const periodDefs = [
    { id: 'p1', start: baseDate, end: addDays(baseDate, 3) },
    { id: 'p2', start: addDays(baseDate, 4), end: endDate },
  ];

  const periods = periodDefs.map((pd, i) => {
    const islands = MINGGUAN_ISLANDS.map((isl) => {
      const group = weatherData[isl.id] || weatherData[isl.col] || {};
      const info = describeIslandPeriod(group[pd.id], data[`${isl.col}_${pd.id}`]);
      return { id: isl.id, label: isl.label, label_long: isl.label_long, ...info };
    });
    const maxRain = islands.reduce((m, it) => Math.max(m, it.rain_level), 0);
    return {
      id: pd.id,
      index: i + 1,
      label: formatIndoRange(pd.start, pd.end, false),
      label_upper: formatIndoRange(pd.start, pd.end, true),
      islands,
      max_rain_level: maxRain,
      rain_islands_count: islands.filter((it) => it.berpotensi).length,
      petir_islands_count: islands.filter((it) => it.petir).length,
    };
  });

  let dinamika = formatPantauanFromData(raw.pantauanData);
  if (!dinamika.length) dinamika = parsePgOrJsonArray(data.pantauan);
  const dinamikaList = dinamika
    .flatMap((line) => String(line).split('\n'))
    .map(cleanPoint)
    .filter((t) => t && t !== '-');

  const peringatanList = parsePgOrJsonArray(flattenNarrative(data.peringatan))
    .map(cleanNarrativeLine)
    .map(cleanPoint)
    .filter((t) => t && t !== '-');

  const rules = Array.isArray(options.phenomenonRules) ? options.phenomenonRules : [];
  const images = options.phenomenonImages && typeof options.phenomenonImages === 'object' ? options.phenomenonImages : {};
  const dinamikaPages = buildDinamikaPages(dinamikaList, rules, images);

  return {
    source: hasRaw ? 'raw_json' : 'text_fallback',
    periode_label: formatIndoRange(baseDate, endDate, true),
    periode_label_title: formatIndoRange(baseDate, endDate, false),
    tgl_mulai_label: formatIndoDate(baseDate),
    tgl_akhir_label: formatIndoDate(endDate),
    forecaster: data.forecaster || '',
    nip: data.nip || '',
    periods,
    islands_order: MINGGUAN_ISLANDS.map((i) => i.id),
    max_rain_level_per_period: periods.map((p) => p.max_rain_level),
    any_rain: periods.some((p) => p.max_rain_level > 0),
    dinamika_list: dinamikaList,
    pantauan_list: dinamikaList,
    dinamika_pages: dinamikaPages,
    dinamika_page_count: dinamikaPages.length,
    peringatan_list: peringatanList,
    catatan_hujan: CATATAN_HUJAN,
  };
}

const BANDARA_PERIODS = [
  { id: 'pagi', label: 'PAGI', jam: '06-12' },
  { id: 'siang', label: 'SIANG', jam: '12-18' },
  { id: 'malam', label: 'MALAM', jam: '18-00' },
  { id: 'dinihari', label: 'DINI HARI', jam: '00-06' },
];

// Bobot kondisi cuaca (sama dengan weatherOptions di client).
const CUACA_WEIGHT = {
  'Cerah': 1, 'Cerah Berawan': 2, 'Berawan': 3, 'Berawan Tebal': 4,
  'Kabut': 5, 'Kabur': 6, 'Hujan Ringan': 7, 'Hujan Sedang': 8, 'Hujan Lebat': 9, 'Hujan Petir': 10,
};

function pickValue(v) {
  const s = v === undefined || v === null ? '' : String(v).trim();
  return s === '-' ? '' : s;
}

function formatRange(min, max, suffix = '') {
  const a = pickValue(min);
  const b = pickValue(max);
  if (!a && !b) return '';
  if (!a || !b || a === b) return `${a || b}${suffix}`;
  return `${a}-${b}${suffix}`;
}

// Visibilitas tunggal atau rentang (vis_val = min, vis_max opsional), satu satuan.
function formatVisRange(min, max, unit) {
  let a = pickValue(min);
  let b = pickValue(max);
  if (a && b && Number.isFinite(Number(a)) && Number.isFinite(Number(b)) && Number(a) > Number(b)) [a, b] = [b, a];
  const range = formatRange(a, b);
  return range ? `${range} ${unit}` : '';
}

// Sama dengan buildHujanTeks di client/src/utils/bandaraHelpers.js.
function buildBandaraHujanText(d) {
  const rainA = pickValue(d.rainA);
  if (!d.rainOn || !rainA) return '';
  const intensitas = (v) => v.replace(/^Hujan\s+/i, '');
  let kalimat = `Berpotensi Hujan ${intensitas(rainA)}`;
  const rainB = pickValue(d.rainB);
  if (rainB) kalimat += ` hingga ${intensitas(rainB)}`;
  const parts = [];
  if (d.petir) parts.push('Petir/Kilat');
  if (d.angin) parts.push('Angin Kencang');
  if (parts.length) kalimat += ` disertai ${parts.join(' dan ')}`;
  return kalimat;
}

function bandaraIcon(d, hasRain) {
  const cuaca = [pickValue(d.genA), pickValue(d.genB)].filter(Boolean);
  const heaviest = cuaca.sort((x, y) => (CUACA_WEIGHT[y] || 0) - (CUACA_WEIGHT[x] || 0))[0] || '';
  if (heaviest === 'Hujan Petir' || (hasRain && d.petir)) return 'petir';
  if (hasRain || /^Hujan/.test(heaviest)) return 'hujan';
  if (heaviest === 'Kabut' || heaviest === 'Kabur') return 'kabut';
  if (heaviest === 'Berawan' || heaviest === 'Berawan Tebal') return 'berawan';
  if (heaviest === 'Cerah') return 'cerah';
  return 'cerah-berawan';
}

function computeBandaraPeriod(def, raw) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const hujan = buildBandaraHujanText(d);
  const hasRain = Boolean(hujan);
  const cuacaParts = [pickValue(d.genA), pickValue(d.genB)].filter(Boolean);
  const angin = formatRange(d.angin_min, d.angin_max, 'KT');
  const arah = formatRange(d.arah_min, d.arah_max, '°');
  const vis = formatVisRange(d.vis_val, d.vis_max, pickValue(d.vis_unit) || 'Km');
  const awan = pickValue(d.awan).toUpperCase().replace(/\s+/g, ' ');
  const suhu = formatRange(d.suhu_min, d.suhu_max, '°C');
  const period = {
    id: def.id,
    label: def.label,
    jam: def.jam,
    suhu_text: suhu,
    cuaca_text: cuacaParts.join(' - '),
    hujan_text: hasRain ? hujan : 'NOSIG',
    has_rain: hasRain,
    angin_text: [angin, arah ? `(${arah})` : ''].filter(Boolean).join(' '),
    vis_text: vis,
    awan_text: awan,
    awan_long: awan.length > 30,
    icon: bandaraIcon(d, hasRain),
  };
  period.is_empty = !suhu && !period.cuaca_text && !angin && !vis && !awan && !hasRain;
  return period;
}

function computeBandara(data) {
  const baseDate = parseDateSafe(data.tgl_id) || new Date();
  const raw = parseJsonObject(data.raw_json);
  const peringatanList = splitNarrativePoints(data.peringatan);
  const common = {
    tgl_label: `${HARI_INDO[baseDate.getDay()]}, ${formatIndoDate(baseDate)}`,
    tgl_iso: toIsoDate(baseDate),
    forecaster: data.forecaster || '',
    nip: data.nip || '',
    peringatan_list: peringatanList,
    peringatan_long: peringatanList.join(' ').length > 110 || peringatanList.length > 2,
    peringatan_xlong: peringatanList.join(' ').length > 220 || peringatanList.length > 3,
  };

  // Bentuk lama (array raw_json.periods) diteruskan apa adanya.
  if (Array.isArray(raw.periods)) {
    return { ...common, periods: raw.periods, periods_count: raw.periods.length, legacy: true };
  }

  const periods = BANDARA_PERIODS.map((def) => computeBandaraPeriod(def, raw[def.id]));
  return {
    ...common,
    periods,
    periods_count: periods.length,
    any_rain: periods.some((p) => p.has_rain),
    all_empty: periods.every((p) => p.is_empty),
  };
}

function computeNowcasting(data) {
  const peringatan = Array.isArray(data.peringatan_json) ? data.peringatan_json : [];
  const meluas = Array.isArray(data.meluas_json) ? data.meluas_json : [];
  return {
    tgl_label: parseDateSafe(data.tgl_id) ? formatIndoDate(parseDateSafe(data.tgl_id)) : "",
    mode_label: data.product_mode === 'UPDATE' ? 'UPDATE Peringatan Dini Cuaca' : 'Peringatan Dini Cuaca',
    waktu_berlaku: `${data.jam_berlaku || '00:00'} - ${data.jam_berakhir || '03:00'} ${data.zona_waktu || 'WITA'}`,
    peringatan_count: peringatan.reduce((sum, g) => sum + (g.kecamatan?.length || 0), 0),
    meluas_count: meluas.reduce((sum, g) => sum + (g.kecamatan?.length || 0), 0),
  };
}

// Arah datang awan → sudut panah gerak awan (derajat, 0 = ke utara). Sama dengan client/src/utils/lewotobiNarrative.js.
const ARAH_SUDUT = {
  Utara: 180, 'Timur Laut': 225, Timur: 270, Tenggara: 315, Selatan: 0, 'Barat Daya': 45, Barat: 90, 'Barat Laut': 135,
};

/** Olahan slide Info Cuaca Lewotobi (satu terbitan). */
function computeLewotobi(data) {
  const input = data.input_json && typeof data.input_json === 'object' ? data.input_json : {};
  const list = (v) => (Array.isArray(v) ? v.filter(Boolean).map(String) : []);
  const isPd = data.mode === 'PD';
  const def = LEWOTOBI_INTENSITAS.find((x) => x.id === input.intensitas);
  const level = isPd ? (def?.level || input.level || 'WASPADA') : 'NORMAL';
  const start = parseDateSafe(data.tgl_id);
  const end = parseDateSafe(data.tgl_berakhir) || start;
  const label = (d) => (d ? `${HARI_INDO[d.getDay()]}, ${formatIndoDate(d)}` : '');
  const kecamatan = list(input.kecamatan);
  const dampakKec = input.dampakLokasiMode === 'custom' ? list(input.dampakKecamatan) : [];

  // Wilayah dikelompokkan per level (Awas → Waspada). input.kecamatanLevel { nama: level } hanya terisi
  // bila forecaster memilih intensitas berbeda per kecamatan; selain itu semua memakai level terbitan.
  const kecLevel = input.kecamatanLevel && typeof input.kecamatanLevel === 'object' ? input.kecamatanLevel : {};
  const levelOf = (k) => (LEWOTOBI_INTENSITAS.some((x) => x.level === kecLevel[k]) ? kecLevel[k] : level);
  const levelGroups = !isPd ? [] : [...LEWOTOBI_INTENSITAS].reverse().map((x) => ({
    level: x.level, key: x.level.toLowerCase(), intensitas_text: x.label, kecamatan: kecamatan.filter((k) => levelOf(k) === x.level),
  })).filter((g) => g.kecamatan.length);

  // Tinggi peta mengikuti kepadatan isi slide (peta mengisi sisa ruang; lihat .map di template).
  const hasDampak = isPd && (input.dampakManual ? Boolean(data.dampak) : list(input.dampak).length > 0);
  const mapHeight = Math.max(280, 470 - (hasDampak ? 60 : 0) - (kecamatan.length > 8 ? 40 : 0)
    - Math.max(0, levelGroups.length - 1) * 60 - (input.narasiManual ? 40 : 0) - (input.rincian ? 20 : 0));
  let map;
  try {
    map = buildLewotobiMap({
      height: mapHeight, kecamatan, map: input.map || null, radarPath: data.radar_path || '',
    });
  } catch (err) {
    console.warn('[Infografis Lewotobi] Peta gagal dibuat:', err.message);
    map = { ready: false, mode: 'none' };
  }
  if (map.selected) map.selected = map.selected.map((k) => ({ ...k, level_key: levelOf(k.name).toLowerCase() }));

  return {
    is_pd: isPd,
    level,
    level_key: level.toLowerCase(),
    intensitas_text: isPd ? (def?.label || '') : '',
    cuaca_text: input.cuacaText || '',
    tgl_label: label(start),
    tgl_akhir_label: label(end),
    beda_hari: Boolean(start && end && start.getTime() !== end.getTime()),
    jam_mulai: data.jam_mulai || '',
    jam_berakhir: data.jam_berakhir || '',
    durasi_jam: data.durasi_jam || null,
    kecamatan,
    level_groups: levelGroups,
    rincian: input.rincian || '',
    petir: isPd && Boolean(input.petir),
    angin: isPd && Boolean(input.angin),
    arah: isPd && ARAH_SUDUT[input.arah] !== undefined
      ? { dari: input.arah, kecepatan: input.kecepatan || '', sudut: ARAH_SUDUT[input.arah] }
      : null,
    // Teks yang diedit manual ditampilkan apa adanya, karena isinya bisa berbeda dari pilihan form.
    narasi_manual: input.narasiManual ? String(data.narasi || '') : '',
    dampak_list: isPd && !input.dampakManual ? list(input.dampak) : [],
    dampak_lokasi: dampakKec,
    dampak_manual: isPd && input.dampakManual ? String(data.dampak || '') : '',
    rekomendasi_list: list(data.rekomendasi_json),
    forecaster: data.forecaster || '',
    map,
  };
}

const SIARAN_IMAGE_DIR = path.join(__dirname, '..', 'uploads', 'siaran-pers');

/** Gambar unggahan Siaran Pers → data URI. Data URL (preview sebelum disimpan) dipakai langsung. */
function loadSiaranImage(src) {
  const value = String(src || '');
  if (/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(value)) return value;
  const name = /^\/uploads\/siaran-pers\/([\w-]+\.(png|jpg))$/.exec(value);
  if (!name) return '';
  try {
    return `data:image/${name[2] === 'png' ? 'png' : 'jpeg'};base64,${fs.readFileSync(path.join(SIARAN_IMAGE_DIR, name[1])).toString('base64')}`;
  } catch {
    return '';
  }
}

const escapeHtml = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Poin editor → { text, html }; html sudah di-escape dan hanya memuat <b>. */
function siaranPoint(html) {
  const lines = htmlToLines(html);
  return {
    text: plainText(html),
    html: lines.map((runs) => runs.map((x) => (x.b ? `<b>${escapeHtml(x.t)}</b>` : escapeHtml(x.t))).join('')).join(' '),
  };
}

const KATA_KECIL = new Set(['di', 'ke', 'dan', 'dari', 'untuk', 'hingga', 'sampai', 'pada', 'dengan', 'serta', 'atau']);
const SINGKATAN = new Set(['NTT', 'BMKG', 'MJO', 'TTS', 'TTU', 'BPBD']);
function siaranTitleCase(value) {
  return String(value || '').split(/\s+/).filter(Boolean).map((w) => {
    if (SINGKATAN.has(w.toUpperCase())) return w.toUpperCase();
    const l = w.toLowerCase();
    return KATA_KECIL.has(l) ? l : l.replace(/(^|[-/("])([a-z])/g, (m, a, b) => a + b.toUpperCase());
  }).join(' ');
}

/** Kalimat-kalimat awal sampai ± max karakter; kalimat pertama selalu utuh. */
function kalimatAwal(text, max) {
  let out = '';
  for (const kalimat of String(text || '').split(/(?<=[.!?])\s+(?=[A-Z])/)) {
    if (out && out.length + kalimat.length > max) break;
    out += (out ? ' ' : '') + kalimat;
  }
  return out;
}

/** Olahan slide Siaran Pers (satu record). */
function computeSiaranPers(data) {
  const isi = parseJsonObject(data.isi_json);
  const arr = (v) => (Array.isArray(v) ? v : []);
  const iso = (v) => { const d = parseDateSafe(v); return d ? toIsoDate(d) : ''; };
  const wilayah = isi.wilayah && typeof isi.wilayah === 'object' ? isi.wilayah : {};
  const tingkat = [...SIARAN_TINGKAT].reverse().map((t) => {
    const names = NTT_KABUPATEN.filter((k) => wilayah[k] === t.id);
    const short = names.map((k) => SHORT_NAMES[k] || k);
    const semua = names.length === NTT_KABUPATEN.length;
    return {
      ...t, wilayah: short, jumlah: names.length, semua, text: semua ? 'Seluruh Kabupaten dan Kota di Wilayah NTT' : joinIndo(short),
    };
  }).filter((t) => t.jumlah);
  const jumlahWilayah = tingkat.reduce((n, t) => n + t.jumlah, 0);
  const skala = ['', 'Sedang', 'Lebat', 'Sangat Lebat', 'Ekstrem'];
  const intensitas = tingkat.length
    ? `${skala[Math.min(...tingkat.map((t) => t.dari))]} – ${skala[Math.max(...tingkat.map((t) => t.sampai))]}` : '';
  const penyerta = [isi.petir && 'petir/kilat', isi.angin && 'angin kencang'].filter(Boolean).join(' dan ');

  let geo = null;
  try { geo = require('./nttMapSvg').getNttMapGeometry(); } catch { geo = null; }
  const warnaOf = (id) => SIARAN_TINGKAT.find((t) => t.id === wilayah[id])?.warna || '';

  const analisis = arr(isi.analisis).map(siaranPoint).filter((x) => x.text);
  const mulai = iso(data.periode_mulai);
  const akhir = iso(data.periode_akhir);
  return {
    jenis: data.jenis || 'SIARAN PERS',
    judul: data.judul || '',
    judul_title: siaranTitleCase(data.judul),
    wilayah_title: siaranTitleCase(isi.wilayahJudul),
    nomor: data.nomor || '',
    tgl_label: tanggalPanjang(iso(data.tgl_id)),
    periode_label: periodeLabel(mulai, akhir),
    analisis_judul: isi.analisisJudul || 'Analisis',
    analisis_points: analisis,
    analisis_list: analisis.map((x) => x.text),
    pembuka: kalimatAwal(analisis[0]?.text, 260),
    faktor: arr(isi.faktor),
    dampak: isi.dampak || '',
    pd_judul: isi.pdJudul || 'Peringatan Dini',
    pd_manual: Boolean(isi.pdManual),
    pd_points: arr(isi.pdPoin).map(siaranPoint).filter((x) => x.text),
    pd_list: arr(isi.pdPoin).map(plainText).filter(Boolean),
    tingkat,
    jumlah_wilayah: jumlahWilayah,
    wilayah_ringkas: jumlahWilayah === NTT_KABUPATEN.length ? 'Seluruh Kab/Kota di NTT' : jumlahWilayah ? `${jumlahWilayah} Kab/Kota di NTT` : '',
    intensitas,
    penyerta: penyerta ? `disertai ${penyerta}${isi.singkat ? ' berdurasi singkat' : ''}` : '',
    bagian: arr(isi.bagian).map((b) => ({ judul: b.judul || '', poin: arr(b.isi).map(siaranPoint).filter((x) => x.text) })).filter((b) => b.poin.length),
    himbauan_judul: isi.himbauanJudul || 'Himbauan',
    himbauan_list: arr(isi.himbauan).map((h) => {
      const point = siaranPoint(h?.html);
      // ringkas = teks pendek khusus infografis; dokumen tetap memakai teks lengkap.
      return { ikon: h?.ikon || 'pantau', text: point.text, slide: h?.ringkas ? { text: h.ringkas, html: escapeHtml(h.ringkas) } : point };
    }).filter((h) => h.text),
    glosarium: arr(isi.glosarium),
    layanan: SIARAN_LAYANAN,
    cover: loadSiaranImage(isi.gambar?.cover),
    citra: arr(isi.gambar?.citra).map((c) => ({ src: loadSiaranImage(c?.path), judul: c?.judul || '' })).filter((c) => c.src),
    peta: geo && jumlahWilayah ? {
      viewBox: geo.viewBox, width: geo.width, height: geo.height, attribution: geo.attribution,
      regions: geo.regions.map((x) => ({ id: x.id, d: x.d, label: x.label, warna: warnaOf(x.id) })),
      inset: { ...geo.inset, regions: geo.inset.regions.map((x) => ({ ...x, warna: warnaOf(x.id) })) },
    } : null,
  };
}

function enrichInfographicData(formId, rawData = {}, options = {}) {
  const data = rawData && typeof rawData === 'object' ? rawData : {};
  const withKontak = (computed) => ({ ...computed, kontak: INFOGRAPHIC_CONTACT });

  if (formId === 'harian') {
    return withKontak(computeHarian(data, options));
  }
  if (formId === 'mingguan') {
    return withKontak(computeMingguan(data, options));
  }
  if (formId === 'bandara') {
    return withKontak(computeBandara(data));
  }
  if (formId === 'lewotobi') {
    return withKontak(computeLewotobi(data));
  }
  if (formId === 'siaran-pers') {
    return withKontak(computeSiaranPers(data));
  }
  if (formId === 'nowcasting') {
    return withKontak(computeNowcasting(data));
  }
  return {};
}

/**
 * Susun objek `assets` untuk template EJS. Dipakai preview editor admin dan render arsip
 * dashboard agar kedua konteks identik.
 */
// Foto background opsional slide Bandara: letakkan file di folder ini (jpg/png/webp).
const BANDARA_PHOTO_DIR = path.join(__dirname, '..', 'templates', 'infographics', 'bandara', 'assets');
const PHOTO_MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
let bandaraPhotoCache = null;

function loadBandaraPhoto() {
  try {
    const name = ['background.jpg', 'background.jpeg', 'background.png', 'background.webp']
      .find((n) => fs.existsSync(path.join(BANDARA_PHOTO_DIR, n)));
    if (!name) return '';
    const file = path.join(BANDARA_PHOTO_DIR, name);
    const mtime = fs.statSync(file).mtimeMs;
    if (bandaraPhotoCache && bandaraPhotoCache.file === file && bandaraPhotoCache.mtime === mtime) {
      return bandaraPhotoCache.uri;
    }
    const uri = `data:${PHOTO_MIME[path.extname(name).toLowerCase()]};base64,${fs.readFileSync(file).toString('base64')}`;
    bandaraPhotoCache = { file, mtime, uri };
    return uri;
  } catch {
    return '';
  }
}

// Ornamen bersama infografis (templates/infographics/assets/), disematkan sebagai data URI.
// ornamen-komodo.png: ilustrasi komodo + ombak (sejak 2026-12-23 tidak dipakai slide mana pun; file dipertahankan).
const SHARED_ASSET_DIR = path.join(__dirname, '..', 'templates', 'infographics', 'assets');
const sharedAssetCache = {};
function loadSharedAsset(name) {
  try {
    const file = path.join(SHARED_ASSET_DIR, name);
    if (!fs.existsSync(file)) return '';
    const mtime = fs.statSync(file).mtimeMs;
    const hit = sharedAssetCache[name];
    if (hit && hit.mtime === mtime) return hit.uri;
    const uri = `data:${PHOTO_MIME[path.extname(name).toLowerCase()] || 'image/png'};base64,${fs.readFileSync(file).toString('base64')}`;
    sharedAssetCache[name] = { mtime, uri };
    return uri;
  } catch {
    return '';
  }
}

function buildInfographicAssets({ assetRow = {}, logoDataUri = '', baseUrl = '', overrides = {} } = {}) {
  const row = assetRow || {};
  return {
    bmkgLogo: logoDataUri,
    baseUrl,
    angin_3000ft: row.angin_3000ft || '',
    angin_3000ft_h1: row.angin_3000ft_h1 || '',
    mjo: row.mjo || '',
    olr: row.olr || '',
    sst_analysis: row.sst_analysis || '',
    tekanan_udara: row.tekanan_udara || '',
    items: Array.isArray(row.items) ? row.items : [],
    foto_bandara: loadBandaraPhoto(),
    ornamen_komodo: loadSharedAsset('ornamen-komodo.png'),
    supergrafis: loadSharedAsset('supergrafis.png'),
    ...(overrides && typeof overrides === 'object' ? overrides : {}),
  };
}

module.exports = {
  formatIndoRange,
  enrichInfographicData,
  buildInfographicAssets,
  matchPhenomena,
  ruleMatchesText,
  NTT_KABUPATEN,
  LEVEL_DEFS,
  MINGGUAN_ISLANDS,
  BANDARA_PERIODS,
};
