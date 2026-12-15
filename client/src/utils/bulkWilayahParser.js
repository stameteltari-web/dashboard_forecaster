// Pengurai teks Input Massal form Peringatan Dini Harian.
// Mencocokkan nama kab/kota NTT secara utuh (batas kata) dengan prioritas nama terpanjang,
// sehingga "Kota Kupang" tidak ikut mencentang Kabupaten Kupang, "Manggarai Barat" tidak
// mencentang Manggarai, dan "Sumba Barat Daya" tidak mencentang Sumba Barat.

import { allKabupaten, nttMap, rainCats } from './wilayahHelpers';

// Alias per kab/kota (nilai = nama persis di allKabupaten / raw_checkboxes).
// Ditulis huruf kecil, spasi tunggal; tanda baca diabaikan saat pencocokan ("Kab." = "kab").
export const KABUPATEN_ALIASES = {
  'Kabupaten Kupang': ['kabupaten kupang', 'kab kupang', 'kupang'],
  'Kota Kupang': ['kota kupang'],
  'TTS': ['tts', 'timor tengah selatan'],
  'TTU': ['ttu', 'timor tengah utara'],
  'Belu': ['belu'],
  'Malaka': ['malaka'],
  'Rote Ndao': ['rote ndao', 'rote'],
  'Sabu Raijua': ['sabu raijua', 'sabu'],
  'Manggarai Barat': ['manggarai barat', 'mabar'],
  'Manggarai': ['manggarai'],
  'Manggarai Timur': ['manggarai timur', 'matim'],
  'Ngada': ['ngada'],
  'Nagekeo': ['nagekeo'],
  'Ende': ['ende'],
  'Sikka': ['sikka'],
  'Flores Timur': ['flores timur', 'flotim'],
  'Lembata': ['lembata'],
  'Alor': ['alor'],
  'Sumba Timur': ['sumba timur'],
  'Sumba Tengah': ['sumba tengah'],
  'Sumba Barat': ['sumba barat'],
  'Sumba Barat Daya': ['sumba barat daya', 'sbd'],
};

// Kata kunci tingkat. Teks yang mengikuti kata kunci masuk ke tingkat itu.
export const BULK_CATEGORIES = [
  { id: 'waspada', label: 'WASPADA', color: 'yellow', keywords: ['waspada', 'sedang-lebat', 'sedang hingga lebat'] },
  { id: 'siaga', label: 'SIAGA', color: 'orange', keywords: ['siaga', 'lebat-sangat lebat', 'lebat hingga sangat lebat'] },
  { id: 'awas', label: 'AWAS', color: 'red', keywords: ['awas', 'ekstrem', 'sangat lebat-ekstrem'] },
  { id: 'angin', label: 'ANGIN KENCANG', color: 'indigo', keywords: ['angin kencang', 'angin'] },
];

// Huruf kecil; semua karakter selain huruf/angka menjadi spasi. Panjang teks tidak berubah,
// sehingga posisi kata kunci dan nama wilayah tetap sebanding.
export function normalizeBulkText(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9]/g, ' ');
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Regex utuh-kata: tidak boleh diapit huruf/angka (mis. "belu" tidak cocok di "belum").
function phraseRegex(phrase) {
  const body = normalizeBulkText(phrase).trim().split(/\s+/).map(escapeRegex).join('\\s+');
  return new RegExp(`(?<![a-z0-9])${body}(?![a-z0-9])`, 'g');
}

const ALIAS_PATTERNS = Object.entries(KABUPATEN_ALIASES)
  .flatMap(([kab, aliases]) => aliases.map(alias => ({ kab, alias, re: phraseRegex(alias) })))
  .sort((a, b) => b.alias.length - a.alias.length);

const CATEGORY_PATTERNS = BULK_CATEGORIES.flatMap(cat =>
  cat.keywords.map(keyword => ({ id: cat.id, re: phraseRegex(keyword) }))
);

/**
 * Temukan semua penyebutan kab/kota di teks (sudah dinormalisasi).
 * Nama terpanjang dicocokkan lebih dulu; rentang teks yang sudah terpakai tidak bisa
 * dicocokkan lagi oleh nama yang lebih pendek.
 * @param {number[][]} used rentang [mulai, akhir] yang sudah terpakai (diisi oleh fungsi ini)
 * @returns {{ kab: string, alias: string, index: number, end: number }[]} urut posisi
 */
export function findKabupatenMentions(normalizedText, used = []) {
  const overlaps = (s, e) => used.some(([us, ue]) => s < ue && e > us);
  const mentions = [];

  ALIAS_PATTERNS.forEach(({ kab, alias, re }) => {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(normalizedText)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (!overlaps(start, end)) {
        used.push([start, end]);
        mentions.push({ kab, alias, index: start, end });
      }
    }
  });

  return mentions.sort((a, b) => a.index - b.index);
}

/**
 * Ubah teks narasi satu hari menjadi daftar kab/kota per tingkat.
 * - Wilayah tanpa kata kunci tingkat sebelumnya masuk WASPADA (perilaku lama).
 * - Bila satu wilayah disebut di beberapa tingkat hujan, dipakai tingkat tertinggi
 *   (sama dengan hasil penerapan ke form) dan dicatat di `notes`.
 * @returns {null | { waspada: string[], siaga: string[], awas: string[], angin: string[], notes: string[] }}
 */
export function parseBulkWarningText(text) {
  if (!String(text || '').trim()) return null;

  const normalized = normalizeBulkText(text);
  const state = { waspada: [], siaga: [], awas: [], angin: [] };
  const notes = [];

  const catPositions = [];
  CATEGORY_PATTERNS.forEach(({ id, re }) => {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(normalized)) !== null) {
      catPositions.push({ id, index: m.index });
    }
  });
  catPositions.sort((a, b) => a.index - b.index);

  const mentions = findKabupatenMentions(normalized);
  let bareKupang = false;

  mentions.forEach(({ kab, alias, index }) => {
    let catId = 'waspada';
    for (let i = catPositions.length - 1; i >= 0; i--) {
      if (catPositions[i].index < index) { catId = catPositions[i].id; break; }
    }
    if (!state[catId].includes(kab)) state[catId].push(kab);
    if (alias === 'kupang') bareKupang = true;
  });

  resolveRainConflicts(state, notes);

  if (bareKupang) {
    notes.push('"Kupang" tanpa kata "Kota" dibaca sebagai Kabupaten Kupang. Tulis "Kota Kupang" untuk kota.');
  }

  sortByMaster(state);
  return { ...state, notes };
}

// Satu wilayah hanya di satu tingkat hujan: pertahankan tingkat tertinggi
// (sama dengan hasil penerapan ke form oleh HarianPage.handleApplyBulk).
function resolveRainConflicts(state, notes) {
  const rainOrder = [...rainCats].reverse(); // awas, siaga, waspada
  rainOrder.forEach((cat, i) => {
    state[cat].forEach(kab => {
      rainOrder.slice(i + 1).forEach(lower => {
        if (state[lower].includes(kab)) {
          state[lower] = state[lower].filter(k => k !== kab);
          notes.push(`${kab} ada di ${lower.toUpperCase()} dan ${cat.toUpperCase()}; dipakai ${cat.toUpperCase()}.`);
        }
      });
    });
  });
}

// Urutkan sesuai urutan master (grid form) agar rapi di preview.
function sortByMaster(state) {
  Object.keys(state).forEach(cat => {
    state[cat] = allKabupaten.filter(k => state[cat].includes(k));
  });
}

// ===================== Input per tingkat + kode pulau =====================

// Kode = 2 huruf pulau + digit indeks (mulai 0) sesuai urutan grid form (nttMap).
// Contoh: PT01 = Kabupaten Kupang + Kota Kupang; PF0 = Manggarai Barat; PS3 = Sumba Barat Daya.
// Kode tanpa digit (mis. "PS") = seluruh kab/kota di pulau itu. "semua" = 22 kab/kota.
export const ISLAND_CODES = [
  { code: 'PT', group: 'P. Timor', label: 'Pulau Timor' },
  { code: 'PL', group: 'Lainnya', label: 'Rote & Sabu' },
  { code: 'PF', group: 'Flores', label: 'Flores, Lembata & Alor' },
  { code: 'PS', group: 'P. Sumba', label: 'Pulau Sumba' },
].map(it => ({ ...it, items: nttMap[it.group].map((kab, i) => ({ digit: i, kab, code: `${it.code}${i}` })) }));

const CODE_RE = /(?<![a-z0-9])(pt|pl|pf|ps)([0-9]*)(?![a-z0-9])/g;
const ALL_RE = /(?<![a-z0-9])(semua|seluruh)(?![a-z0-9])/g;
// Kata sambung yang boleh ada di kotak per tingkat tanpa dianggap salah ketik.
const FILLER_WORDS = new Set(['dan', 'serta', 'kab', 'kabupaten', 'kota', 'di', 'wilayah', 'ntt', 'p', 'pulau']);

/** Kode singkat untuk satu kab/kota (mis. "PT1" untuk Kota Kupang). */
export function kabupatenCode(kab) {
  for (const isl of ISLAND_CODES) {
    const it = isl.items.find(x => x.kab === kab);
    if (it) return it.code;
  }
  return '';
}

/**
 * Urai isi satu kotak tingkat: kode pulau, "semua", dan/atau nama lengkap/singkatan.
 * @returns {{ kabs: string[], notes: string[] }}
 */
export function parseLevelText(text) {
  const normalized = normalizeBulkText(text);
  const used = [];
  const found = new Set();
  const notes = [];
  let bareKupang = false;

  ALL_RE.lastIndex = 0;
  let m;
  while ((m = ALL_RE.exec(normalized)) !== null) {
    used.push([m.index, m.index + m[0].length]);
    allKabupaten.forEach(k => found.add(k));
  }

  CODE_RE.lastIndex = 0;
  while ((m = CODE_RE.exec(normalized)) !== null) {
    used.push([m.index, m.index + m[0].length]);
    const island = ISLAND_CODES.find(it => it.code === m[1].toUpperCase());
    if (!m[2]) {
      island.items.forEach(it => found.add(it.kab));
      continue;
    }
    const bad = [];
    [...m[2]].forEach(d => {
      const it = island.items[Number(d)];
      if (it) found.add(it.kab);
      else bad.push(d);
    });
    if (bad.length) {
      notes.push(`Kode ${island.code}${[...new Set(bad)].join('')} tidak ada: ${island.label} hanya ${island.code}0–${island.code}${island.items.length - 1}.`);
    }
  }

  findKabupatenMentions(normalized, used).forEach(({ kab, alias }) => {
    found.add(kab);
    if (alias === 'kupang') bareKupang = true;
  });

  // Sisa teks yang tidak dikenali (salah ketik) dilaporkan agar tidak terlewat diam-diam.
  const rest = normalized.split('');
  used.forEach(([s, e]) => { for (let i = s; i < e; i++) rest[i] = ' '; });
  const unknown = rest.join('').split(/\s+/).filter(w => w && !FILLER_WORDS.has(w));
  if (unknown.length) {
    notes.push(`Tidak dikenali: ${[...new Set(unknown)].join(', ')}.`);
  }
  if (bareKupang) {
    notes.push('"Kupang" tanpa kata "Kota" dibaca sebagai Kabupaten Kupang. Pakai "Kota Kupang" atau PT1 untuk kota.');
  }

  return { kabs: allKabupaten.filter(k => found.has(k)), notes };
}

/**
 * Urai 4 kotak tingkat satu hari ({ waspada, siaga, awas, angin } berisi teks).
 * @returns {null | { waspada: string[], siaga: string[], awas: string[], angin: string[], notes: string[] }}
 *          null bila keempat kotak kosong (hari itu tidak diterapkan).
 */
export function parseBulkLevelInputs(levelTexts) {
  const cats = BULK_CATEGORIES.map(c => c.id);
  if (!cats.some(c => String(levelTexts?.[c] || '').trim())) return null;

  const state = { waspada: [], siaga: [], awas: [], angin: [] };
  const notes = [];
  cats.forEach(c => {
    const t = levelTexts?.[c] || '';
    if (!t.trim()) return;
    const r = parseLevelText(t);
    state[c] = r.kabs;
    const label = BULK_CATEGORIES.find(x => x.id === c).label;
    r.notes.forEach(n => notes.push(`${label}: ${n}`));
  });

  resolveRainConflicts(state, notes);
  sortByMaster(state);
  return { ...state, notes };
}
