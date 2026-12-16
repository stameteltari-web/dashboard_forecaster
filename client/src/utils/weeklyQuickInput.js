/**
 * Input Cepat Prospek Mingguan — fungsi murni untuk mengisi `weatherData`
 * ({ [islandId]: { p1: {genA, genB, rainOn, rainA, rainB, petir, angin}, p2: {...} } }).
 * Bentuk data sama dengan form (MingguanPage); tidak ada perubahan format simpan.
 */
import { islandGroups, weatherOptions, rainOptions } from './wilayahHelpers.js';

export const PERIODS = ['p1', 'p2'];

/** Kode cuaca umumnya (sandi singkat). */
export const GEN_CODES = {
  C: 'Cerah',
  CB: 'Cerah Berawan',
  B: 'Berawan',
  BT: 'Berawan Tebal',
  KAB: 'Kabut',
  KBR: 'Kabur',
  HR: 'Hujan Ringan',
  HS: 'Hujan Sedang',
  HL: 'Hujan Lebat',
  HP: 'Hujan Petir',
};

/** Kode potensi hujan (diawali "+"). */
export const RAIN_CODES = {
  HR: 'Hujan Ringan',
  HS: 'Hujan Sedang',
  HL: 'Hujan Lebat',
  HSL: 'Hujan Sangat Lebat',
};

/** Kode pulau; nama pulau (min. 3 huruf) juga diterima. */
export const ISLAND_CODES = {
  PT: 'PTimor',
  PR: 'PRote',
  PB: 'PSabu',
  PF: 'PFlores',
  PD: 'PAdsole',
  PA: 'PAlpan',
  PS: 'PSumba',
};

const ISLAND_NAMES = {
  PTimor: ['TIMOR'],
  PRote: ['ROTE'],
  PSabu: ['SABU'],
  PFlores: ['FLORES'],
  PAdsole: ['ADSOLE', 'ADONARA', 'SOLOR', 'LEMBATA'],
  PAlpan: ['ALPAN', 'ALOR', 'PANTAR'],
  PSumba: ['SUMBA'],
};

const ALL_WORDS = ['SEMUA', 'ALL'];

export const islandLabel = (id) => islandGroups.find(g => g.id === id)?.short || id;

export function emptyWeatherData() {
  const out = {};
  islandGroups.forEach(g => { out[g.id] = { p1: {}, p2: {} }; });
  return out;
}

/** Urutkan rentang menurut bobot; A==B atau B kosong → B = '-'. */
export function sortRange(a, b, options) {
  const w = (v) => options.find(o => o.value === v)?.weight ?? 99;
  if (!a || a === '-') return { a: '-', b: '-' };
  if (!b || b === '-' || b === a) return { a, b: '-' };
  return w(a) <= w(b) ? { a, b } : { a: b, b: a };
}

/** Normalisasi satu isian kondisi (dipakai Per Kondisi & sandi). */
export function buildCell({ genA, genB, rainOn, rainA, rainB, petir, angin }) {
  const gen = sortRange(genA, genB, weatherOptions);
  const on = Boolean(rainOn && rainA && rainA !== '-');
  const rain = on ? sortRange(rainA, rainB, rainOptions) : { a: '-', b: '-' };
  return {
    genA: gen.a,
    genB: gen.b,
    rainOn: on,
    rainA: rain.a,
    rainB: rain.b,
    petir: on && Boolean(petir),
    angin: on && Boolean(angin),
  };
}

export function isCellFilled(cell) {
  return Boolean(cell && ((cell.genA && cell.genA !== '-') || cell.rainOn));
}

/** Teks ringkas satu isian, mis. "CB–BT · HR–HS · petir". */
export function describeCell(cell) {
  if (!isCellFilled(cell)) return 'Kosong';
  const short = (v, codes) => Object.keys(codes).find(k => codes[k] === v) || v;
  const parts = [];
  if (cell.genA && cell.genA !== '-') {
    parts.push(cell.genB && cell.genB !== '-' ? `${short(cell.genA, GEN_CODES)}–${short(cell.genB, GEN_CODES)}` : short(cell.genA, GEN_CODES));
  }
  if (cell.rainOn) {
    parts.push(`+${cell.rainB && cell.rainB !== '-' ? `${short(cell.rainA, RAIN_CODES)}–${short(cell.rainB, RAIN_CODES)}` : short(cell.rainA, RAIN_CODES)}`);
    if (cell.petir) parts.push('petir');
    if (cell.angin) parts.push('angin');
  } else {
    parts.push('tanpa hujan');
  }
  return parts.join(' · ');
}

function resolveIsland(token) {
  if (ISLAND_CODES[token]) return [ISLAND_CODES[token]];
  if (ALL_WORDS.includes(token)) return islandGroups.map(g => g.id);
  if (token.length >= 3) {
    const hit = Object.keys(ISLAND_NAMES).find(id => ISLAND_NAMES[id].some(n => n.startsWith(token)));
    if (hit) return [hit];
  }
  return null;
}

function parseRange(token, codes) {
  const parts = token.split(/[-–]/).filter(Boolean);
  if (!parts.length || parts.length > 2) return null;
  const vals = parts.map(p => codes[p]);
  if (vals.some(v => !v)) return null;
  return { a: vals[0], b: vals[1] || '-' };
}

/**
 * Sandi singkat, satu baris per isian:
 *   PULAU... [1|2] UMUMNYA [+HUJAN] [P] [A]
 *   mis. "PT 1 CB-BT +HR-HS P", "ROTE SABU CB-B", "SEMUA 2 B-BT +HR"
 * @returns {{ entries: Array<{line, island, period, cell}>, errors: Array<{line, text, message}> }}
 */
export function parseWeeklyCode(text) {
  const entries = [];
  const errors = [];
  String(text || '').split(/\r?\n/).forEach((raw, idx) => {
    const line = idx + 1;
    const src = raw.replace(/[,;]/g, ' ').trim();
    if (!src || src.startsWith('#')) return;
    const tokens = src.toUpperCase().split(/\s+/);
    const fail = (message) => errors.push({ line, text: raw.trim(), message });

    const islands = [];
    let i = 0;
    for (; i < tokens.length; i += 1) {
      const ids = resolveIsland(tokens[i]);
      if (!ids) break;
      ids.forEach(id => { if (!islands.includes(id)) islands.push(id); });
    }
    if (!islands.length) return fail(`Pulau "${tokens[0]}" tidak dikenal`);

    let periods = PERIODS;
    if (tokens[i] === '1' || tokens[i] === '2') {
      periods = [tokens[i] === '1' ? 'p1' : 'p2'];
      i += 1;
    }

    const cell = { genA: '-', genB: '-', rainOn: false, rainA: '-', rainB: '-', petir: false, angin: false };
    let hasGen = false;
    for (; i < tokens.length; i += 1) {
      const t = tokens[i];
      if (t.startsWith('+')) {
        const r = parseRange(t.slice(1), RAIN_CODES);
        if (!r) return fail(`Kode hujan "${t}" tidak dikenal (HR, HS, HL, HSL)`);
        cell.rainOn = true; cell.rainA = r.a; cell.rainB = r.b;
      } else if (t === 'P') {
        cell.petir = true;
      } else if (t === 'A') {
        cell.angin = true;
      } else if (!hasGen) {
        const g = parseRange(t, GEN_CODES);
        if (!g) return fail(`Kode cuaca "${t}" tidak dikenal`);
        cell.genA = g.a; cell.genB = g.b; hasGen = true;
      } else {
        return fail(`Kode "${t}" tidak dikenal`);
      }
    }
    if (!hasGen && !cell.rainOn) return fail('Isi kode cuaca umumnya, mis. CB-BT');
    if ((cell.petir || cell.angin) && !cell.rainOn) return fail('P (petir) / A (angin) hanya bersama potensi hujan (+HR…)');

    const built = buildCell(cell);
    islands.forEach(island => periods.forEach(period => entries.push({ line, island, period, cell: built })));
  });
  return { entries, errors };
}

/** Terapkan entri (urut; entri terakhir menimpa). Mengembalikan weatherData baru. */
export function applyEntries(weatherData, entries) {
  const next = {};
  islandGroups.forEach(g => {
    next[g.id] = { p1: { ...(weatherData?.[g.id]?.p1 || {}) }, p2: { ...(weatherData?.[g.id]?.p2 || {}) } };
  });
  entries.forEach(({ island, period, cell }) => {
    if (next[island]) next[island][period] = { ...cell };
  });
  return next;
}

/** Hasil akhir per isian dari daftar entri (untuk pratinjau). */
export function previewEntries(entries) {
  const map = new Map();
  entries.forEach(e => map.set(`${e.island}:${e.period}`, e));
  return islandGroups.flatMap(g => PERIODS.map(p => map.get(`${g.id}:${p}`)).filter(Boolean));
}

/** Salin isian periode `from` ke `to` (semua pulau atau daftar tertentu). */
export function copyPeriod(weatherData, from, to, islands = null) {
  const ids = islands || islandGroups.map(g => g.id);
  return applyEntries(weatherData, ids.map(island => ({
    island,
    period: to,
    cell: { ...(weatherData?.[island]?.[from] || {}) },
  })));
}

export function periodHasData(weatherData, period, islands = null) {
  const ids = islands || islandGroups.map(g => g.id);
  return ids.some(id => isCellFilled(weatherData?.[id]?.[period]));
}

export function weatherDataHasAny(weatherData) {
  return PERIODS.some(p => periodHasData(weatherData, p));
}

/**
 * Dari prospek sebelumnya: 'exact' = P I→P I, P II→P II; 'shift' = P II lama → P I, P II dikosongkan.
 */
export function fromPrevious(prevWeatherData, mode = 'shift') {
  const out = emptyWeatherData();
  islandGroups.forEach(g => {
    const prev = prevWeatherData?.[g.id] || {};
    if (mode === 'exact') {
      out[g.id] = { p1: { ...(prev.p1 || {}) }, p2: { ...(prev.p2 || {}) } };
    } else {
      out[g.id] = { p1: { ...(prev.p2 || {}) }, p2: {} };
    }
  });
  return out;
}
