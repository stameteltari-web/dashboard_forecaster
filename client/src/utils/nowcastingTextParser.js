/**
 * Helper Nowcasting — membaca teks "Peringatan Dini Cuaca" (format WhatsApp) menjadi daftar kecamatan NTT.
 * Fungsi murni tanpa React. Kecamatan selalu dicocokkan DI DALAM kabupatennya, dan setiap nama di teks
 * menghasilkan satu item (cocok / beda ejaan / tidak cocok), sehingga tidak ada nama yang hilang diam-diam.
 */

export const STATUS = { WARNING: 'PERINGATAN', SPREAD: 'MELUAS' };
export const IGNORED = 'ABAIKAN';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'mei', 'jun', 'jul', 'agu', 'sep', 'okt', 'nov', 'des'];
const KAB_ALIASES = {
  tts: 'Timor Tengah Selatan', ttu: 'Timor Tengah Utara', sbd: 'Sumba Barat Daya',
  flotim: 'Flores Timur', mabar: 'Manggarai Barat', matim: 'Manggarai Timur',
};
const DOC_TITLE = /peringatan\s+dini\s+cuaca/i;
const SPREAD_MARK = /(?:\bdan\s+)?(?:\b(?:masih|dapat|berpotensi|bisa|akan)\s+)*\bmeluas\b/gi;
const END_MARK = /\bkondisi\s+ini\b|\bdiperkirakan\b|\bprakirawan\b|\bforecaster\b|https?:\/\/|\bhingga\s+(?:pkl|pukul)/i;

/** Huruf saja, huruf kecil. Awalan "Kota" TIDAK dibuang (Kota Kupang ≠ Kabupaten Kupang). */
const keyOf = (s) => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');

function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    for (let j = 1; j <= b.length; j += 1) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** Kandidat terdekat; `clear` bila satu kandidat jelas paling dekat dan selisihnya kecil. */
function nearest(key, list) {
  const ranked = list
    .map((item) => ({ item, d: Math.min(distance(key, item.key), distance(key, item.key.replace(/^kota/, ''))) }))
    .sort((a, b) => a.d - b.d);
  const limit = key.length < 8 ? 1 : 2;
  const clear = ranked.length > 0 && key.length >= 4 && ranked[0].d <= limit && (ranked.length === 1 || ranked[1].d > ranked[0].d);
  return { clear, best: ranked[0]?.item || null, top: ranked.slice(0, 3).map((r) => r.item) };
}

export const kabLabel = (name) => (/^kota\s/i.test(name) ? name : `Kab. ${name}`);

/** Daftar pencarian dari atribut GeoJSON ntt_kecamatan. */
export function buildIndex(features) {
  const kabMap = new Map();
  const byCode = new Map();
  features.forEach(({ properties: p }) => {
    if (!kabMap.has(p.adm2_name)) kabMap.set(p.adm2_name, { name: p.adm2_name, key: keyOf(p.adm2_name), kecamatan: [] });
    const kec = { code: p.adm3_pcode, name: p.adm3_name, kab: p.adm2_name, key: keyOf(p.adm3_name) };
    kabMap.get(p.adm2_name).kecamatan.push(kec);
    byCode.set(kec.code, kec);
  });
  const kabupaten = [...kabMap.values()].sort((a, b) => a.name.localeCompare(b.name));
  kabupaten.forEach((k) => k.kecamatan.sort((a, b) => a.name.localeCompare(b.name)));
  return { kabupaten, byCode };
}

const cleanText = (raw) => String(raw || '')
  .replace(/\r\n?/g, '\n')
  .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '')
  .replace(/\u00A0/g, ' ')
  .replace(/[\u2018\u2019\u02BC\u0060\u00B4]/g, "'")
  .replace(/[*_~]/g, '');

/** Header kabupaten di teks: [{ start, end, raw, kab|null, fuzzy }]. */
function findHeaders(text, index) {
  const names = index.kabupaten.filter((k) => !/^kota\s/i.test(k.name)).map((k) => k.name)
    .concat(Object.keys(KAB_ALIASES))
    .sort((a, b) => b.length - a.length)
    .map(escapeRe)
    .join('|');
  const re = new RegExp(
    `\\b(?:Kabupaten|Kab\\b\\.?)\\s*(${names})\\b[ \\t]*:?`
    + '|(?:^|\\n)[ \\t]*(Kota[ \\t]+Kupang)\\b[ \\t]*:?'
    + "|\\b((?:Kabupaten|Kab\\b\\.?|Kota)[ \\t]+[A-Za-z' .-]{2,40}?)[ \\t]*:",
    'gi',
  );
  const out = [];
  for (const m of text.matchAll(re)) {
    const raw = m[0].replace(/[:\n]/g, '').trim();
    let kab = null;
    let fuzzy = false;
    if (m[1]) {
      const alias = KAB_ALIASES[keyOf(m[1])];
      kab = index.kabupaten.find((k) => k.key === keyOf(alias || m[1])) || null;
    } else {
      const isKota = /^kota/i.test(raw);
      const key = keyOf(isKota ? raw : raw.replace(/^(kabupaten|kab\.?)\s*/i, ''));
      const pool = index.kabupaten.filter((k) => /^kota\s/i.test(k.name) === isKota);
      kab = pool.find((k) => k.key === key) || null;
      if (!kab) {
        const near = nearest(key, pool);
        if (near.clear) { kab = near.best; fuzzy = true; }
      }
    }
    out.push({ start: m.index, end: m.index + m[0].length, raw, kab, fuzzy });
  }
  return out;
}

function splitNames(segment) {
  const s = segment.replace(/\bdan\s+(?:daerah\s+|wilayah\s+)?sekitarnya\b/gi, ',');
  // Daftar berkoma: baris baru di tengah daftar hanyalah pembungkusan teks. Tanpa koma: satu nama per baris.
  const unwrapped = s.includes(',') ? s.replace(/\n(?!\s*\n)/g, ' ') : s;
  return unwrapped
    .split(/[,;\n]|\bdan\b/i)
    .map((n) => n.replace(/^[\s\-•.:\d)]+|[\s.:]+$/g, '').replace(/^(?:kecamatan|kec\.?)\s+/i, '').replace(/\s+/g, ' ').trim())
    .filter((n) => keyOf(n));
}

function matchName(name, kab, index) {
  const key = keyOf(name);
  const suggestions = [];
  if (kab) {
    const exact = kab.kecamatan.find((k) => k.key === key);
    if (exact) return { match: 'exact', code: exact.code, suggestions };
    const near = nearest(key, kab.kecamatan);
    if (near.clear) return { match: 'fuzzy', code: near.best.code, suggestions: near.top.map((k) => k.code) };
    suggestions.push(...near.top.map((k) => k.code));
  }
  index.kabupaten.forEach((k) => {
    if (k === kab) return;
    const other = k.kecamatan.find((c) => c.key === key);
    if (other) suggestions.unshift(other.code);
  });
  return { match: 'none', code: null, suggestions: [...new Set(suggestions)].slice(0, 4) };
}

const TIME = '(\\d{1,2})[:.](\\d{2})';
function parseMeta(text) {
  const d = text.match(new RegExp(`(\\d{1,2})\\s+([A-Za-z]{3,9})\\s+(\\d{4})(?:\\s*,?\\s*(?:pkl|pukul)\\.?\\s*${TIME})?`, 'i'));
  const month = d ? MONTHS.indexOf(d[2].slice(0, 3).toLowerCase()) : -1;
  const wita = (h, mi) => Date.UTC(Number(d[3]), month, Number(d[1]), Number(h) - 8, Number(mi));
  const s = text.match(new RegExp(`\\bpada\\s+(?:pkl|pukul)\\.?\\s*${TIME}`, 'i'));
  const e = text.match(new RegExp(`\\b(?:hingga|sampai(?:\\s+dengan)?|s/d)\\s+(?:pkl|pukul)?\\.?\\s*${TIME}`, 'i'));
  const issuedAt = month >= 0 && d[4] ? wita(d[4], d[5]) : null;
  let endAt = month >= 0 && e ? wita(e[1], e[2]) : null;
  if (endAt != null && issuedAt != null && endAt < issuedAt) endAt += 24 * 3600 * 1000;
  const hhmm = (m) => (m ? `${m[1].padStart(2, '0')}:${m[2]}` : '');
  return {
    isUpdate: /^\W*update\b/i.test(text),
    dateLabel: month >= 0 ? `${Number(d[1])} ${d[2]} ${d[3]}` : '',
    issued: d && d[4] ? hhmm([null, d[4], d[5]]) : '',
    start: hhmm(s),
    end: hhmm(e),
    issuedAt,
    endAt,
  };
}

/** Satu tempelan bisa berisi beberapa pesan; pemisahnya baris judul "Peringatan Dini Cuaca". */
export function splitDocuments(raw) {
  const docs = [];
  let cur = [];
  let hasList = false;
  String(raw || '').replace(/\r\n?/g, '\n').split('\n').forEach((line) => {
    if (DOC_TITLE.test(line) && hasList) {
      docs.push(cur.join('\n').trim());
      cur = [];
      hasList = false;
    }
    if (/\b(?:kabupaten|kab\.?|kota)\s/i.test(line) && !DOC_TITLE.test(line)) hasList = true;
    cur.push(line);
  });
  docs.push(cur.join('\n').trim());
  return docs.filter(Boolean);
}

/**
 * Satu pesan → { meta, items[], unknownKab[] }.
 * item: { id, name, kabRaw, kab, kabFuzzy, status, match: exact|fuzzy|none, code, suggestions[] }
 */
export function parseDocument(raw, index) {
  const text = cleanText(raw);
  const headers = findHeaders(text, index);
  const marks = [...text.matchAll(SPREAD_MARK)].map((m) => ({ start: m.index, end: m.index + m[0].length }));
  const items = [];
  const add = (name, header, status) => {
    const kab = header?.kab || null;
    items.push({
      id: items.length,
      name,
      kabRaw: header?.raw || '',
      kab: kab?.name || null,
      kabFuzzy: Boolean(header?.fuzzy),
      status,
      ...matchName(name, kab, index),
    });
  };

  // Penanda "meluas" berlaku bila ada kabupaten sebelumnya, atau tepat sebelum kabupaten pertama.
  const first = headers[0]?.start ?? 0;
  const spread = marks.find((m) => m.start > first || first - m.end <= 40);

  headers.forEach((h, i) => {
    let body = text.slice(h.end, headers[i + 1]?.start ?? text.length);
    if (spread && spread.start >= h.end && spread.start < h.end + body.length) {
      const gap = body.slice(spread.end - h.end);
      body = body.slice(0, spread.start - h.end);
      // Nama setelah "meluas ke" yang tidak diawali kabupaten tetap dilaporkan.
      const orphan = gap.replace(/^\s*(?:ke\b)?\s*(?:wilayah\b)?\s*:?/i, '').split(END_MARK)[0];
      const status = spread.start < h.start ? STATUS.SPREAD : STATUS.WARNING;
      splitNames(body.split(END_MARK)[0]).forEach((n) => add(n, h, status));
      if (orphan.includes(',')) splitNames(orphan).forEach((n) => add(n, null, STATUS.SPREAD));
      return;
    }
    const status = spread && spread.start < h.start ? STATUS.SPREAD : STATUS.WARNING;
    splitNames(body.split(END_MARK)[0]).forEach((n) => add(n, h, status));
  });

  return { meta: parseMeta(text), items };
}

/** Kode kecamatan akhir suatu item setelah pilihan forecaster (null = belum cocok / diabaikan). */
export function resolvedCode(item, overrides = {}) {
  const o = overrides[item.id];
  if (o === IGNORED) return null;
  return o || item.code;
}

/** Gabungan semua teks aktif: Map kode → { status, sources[docId] }. Peringatan mengalahkan meluas. */
export function mergeDocuments(docs) {
  const out = new Map();
  docs.filter((d) => d.active).forEach((d) => {
    d.parsed.items.forEach((it) => {
      const code = resolvedCode(it, d.overrides);
      if (!code) return;
      const cur = out.get(code) || { status: it.status, sources: [] };
      if (it.status === STATUS.WARNING) cur.status = STATUS.WARNING;
      if (!cur.sources.some((s) => s.docId === d.id && s.status === it.status)) cur.sources.push({ docId: d.id, status: it.status });
      out.set(code, cur);
    });
  });
  return out;
}
