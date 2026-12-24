// Rumus & rekap skor kualitas penulisan sandi, dipakai bersama oleh services/tafQuality.js dan services/metarQuality.js.
const PENALTY = { error: 20, warning: 5 };
const UNASSIGNED = 'Belum Di-assign';

/** issues dari validator → { score, errors, warnings, issues }. Info dan aturan di `ignored` tidak dinilai. */
function scoreIssues(rawIssues, rules, ignored = new Set()) {
  const issues = rawIssues
    .filter((i) => PENALTY[i.level] && !ignored.has(i.rule))
    .map((i) => ({ level: i.level, rule: i.rule, ref: rules[i.rule]?.ref || i.ref || '', message: i.message }));
  const errors = issues.filter((i) => i.level === 'error').length;
  const warnings = issues.length - errors;
  return { score: Math.max(0, 100 - errors * PENALTY.error - warnings * PENALTY.warning), errors, warnings, issues };
}

/** Simpan hasil validasi di memori; dikosongkan bila penuh. */
function memoize(max) {
  const cache = new Map();
  return (key, compute) => {
    if (cache.has(key)) return cache.get(key);
    const value = compute();
    if (cache.size >= max) cache.clear();
    cache.set(key, value);
    return value;
  };
}

/** Ringkas daftar item (dengan field quality). null bila tidak ada yang dinilai. */
function summarize(items, rules) {
  const rated = items.filter((t) => t.quality);
  if (!rated.length) return null;
  const hits = {};
  rated.forEach((t) => new Set(t.quality.issues.map((i) => i.rule)).forEach((r) => { hits[r] = (hits[r] || 0) + 1; }));
  const top = Object.entries(hits).sort((a, b) => b[1] - a[1])[0];
  return {
    count: rated.length,
    score: Number((rated.reduce((s, t) => s + t.quality.score, 0) / rated.length).toFixed(2)),
    cleanCount: rated.filter((t) => !t.quality.issues.length).length,
    errors: rated.reduce((s, t) => s + t.quality.errors, 0),
    warnings: rated.reduce((s, t) => s + t.quality.warnings, 0),
    topIssue: top ? { rule: top[0], label: rules[top[0]]?.label || top[0], count: top[1] } : null,
  };
}

const nameKey = (s) => String(s || UNASSIGNED).trim().toLowerCase();

/**
 * Rekap per orang (dibatasi `month` bila diisi) dan tren 12 bulan (dibatasi `person` bila diisi).
 * items: { tanggal 'YYYY-MM-DD', name, quality } satu tahun.
 */
function buildRecap(items, rules, { year, month, person } = {}) {
  const groups = new Map();
  items.filter((t) => !month || t.tanggal.startsWith(month)).forEach((t) => {
    const k = nameKey(t.name);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  });
  const summary = [...groups.values()]
    .map((list) => ({ name: String(list[0].name || '').trim() || UNASSIGNED, ...summarize(list, rules) }))
    .filter((s) => s.count);
  const mine = person ? items.filter((t) => nameKey(t.name) === nameKey(person)) : items;
  const trend = Array.from({ length: 12 }, (_, i) => {
    const s = summarize(mine.filter((t) => t.tanggal.startsWith(`${year}-${String(i + 1).padStart(2, '0')}`)), rules);
    return { score: s?.score ?? null, count: s?.count || 0 };
  });
  return { summary, trend };
}

module.exports = { PENALTY, UNASSIGNED, scoreIssues, memoize, buildRecap };
