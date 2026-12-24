// Skor kualitas penulisan sandi TAF, dari hasil TAF Validator (SOP TAF BMKG 2025).
// Dihitung saat dibaca (tidak disimpan), sehingga semua TAF di Data TAF otomatis tervalidasi dan
// skor selalu mengikuti sandi serta aturan validator terbaru. Terpisah dari skor verifikasi (akurasi vs METAR).
const { validateTaf, RULES } = require('../utils/tafValidator');
const { scoreIssues, memoize, buildRecap } = require('../utils/qualityScore');

// K1 (jendela kirim) menilai jam sekarang, bukan isi sandi; waktu kirim sebenarnya tidak tercatat.
const IGNORED_RULES = new Set(['K1']);
const cached = memoize(5000);

/** Validasi satu TAF tersimpan. null bila tidak bisa dinilai (kosong, NIL, CNL). */
function evaluateTafQuality(sandi, tanggal, jam) {
  const text = String(sandi || '').trim();
  const startMs = Date.parse(`${tanggal}T${String(jam).padStart(2, '0')}:00:00Z`);
  if (!text || !Number.isFinite(startMs)) return null;
  return cached(`${startMs}|${text}`, () => {
    // nowMs di dalam jendela kirim dan refMs = awal slot, agar bulan sandi dibaca pada masa TAF itu.
    const r = validateTaf(text, { nowMs: startMs - 50 * 60000, refMs: startMs });
    return r.parsed?.nil || r.parsed?.cnl ? null : scoreIssues(r.issues, RULES, IGNORED_RULES);
  });
}

/** Rekap untuk halaman Performa. rows: { tanggal, jam_utc, sandi_taf, forecaster_name } satu tahun. */
function buildQualityRecap(rows, { year, month, forecaster } = {}) {
  const items = rows.map((r) => ({ tanggal: r.tanggal, name: r.forecaster_name, quality: evaluateTafQuality(r.sandi_taf, r.tanggal, r.jam_utc) }));
  const { summary, trend } = buildRecap(items, RULES, { year, month, person: forecaster });
  return {
    summary: summary.map(({ name, count, ...s }) => ({ forecaster: name, tafCount: count, ...s })),
    trend: trend.map((t) => t.score),
  };
}

module.exports = { evaluateTafQuality, buildQualityRecap };
