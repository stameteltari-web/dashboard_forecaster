// Skor kualitas penulisan sandi METAR/SPECI, dari hasil METAR Validator (Perdeputi BMKG No. 1/2017).
// Dihitung saat dibaca (tidak disimpan). Tiap laporan dinilai dari sandinya sendiri: pemeriksaan yang
// membandingkan dengan laporan sebelumnya (kriteria SPECI, kewajaran suhu/QNH) tidak ikut menilai.
const { validateMetar, RULES } = require('../utils/metarValidator');
const { scoreIssues, memoize, buildRecap } = require('../utils/qualityScore');

const cached = memoize(40000); // ± 2 tahun METAR 30 menitan

/** Validasi satu laporan tersimpan. observedAt = waktu pengamatan. null bila tidak bisa dinilai (kosong, NIL). */
function evaluateMetarQuality(sandi, observedAt) {
  const text = String(sandi || '').trim();
  const obsMs = observedAt ? new Date(observedAt).getTime() : NaN;
  if (!text || !Number.isFinite(obsMs)) return null;
  return cached(`${obsMs}|${text}`, () => {
    const r = validateMetar(text, { nowMs: obsMs, refMs: obsMs });
    return r.parsed?.nil ? null : { ...scoreIssues(r.issues, RULES), auto: Boolean(r.parsed?.auto) };
  });
}

/** Rekap untuk halaman Performa. METAR AUTO dibuat alat, jadi tidak dihitung ke performa observer. rows: { tanggal, observed_at, sandi_metar, observer_name } satu tahun. */
function buildMetarQualityRecap(rows, { year, month, observer } = {}) {
  const items = rows.map((r) => ({ tanggal: r.tanggal, name: r.observer_name, quality: evaluateMetarQuality(r.sandi_metar, r.observed_at) }))
    .filter((t) => !t.quality?.auto);
  return buildRecap(items, RULES, { year, month, person: observer });
}

module.exports = { evaluateMetarQuality, buildMetarQualityRecap };
