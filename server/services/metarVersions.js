/**
 * Data METAR menyimpan versi terakhir tiap laporan (2026-12-30). Baris versi lama dari 24–30 Desember 2026 mungkin
 * masih ada, jadi semua fitur membaca lewat metarRelation(): satu versi per jam pengamatan, yang terakhir diterima GTS.
 */
const pool = require('../db');

let ready = false;

/** Kolom versi ada setelah migration 037. Hasil false tidak disimpan, supaya terbaca begitu migration dijalankan. */
async function hasVersions() {
  if (!ready) {
    const { rows } = await pool.query(
      "SELECT COUNT(*)::int AS n FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'database_metar' AND column_name IN ('received_at', 'slot_at', 'report_type')"
    );
    ready = rows[0].n === 3;
  }
  return ready;
}

const NEWEST = 'COALESCE(received_at, created_at) DESC, id DESC';

/**
 * Pengganti nama tabel di klausa FROM (wajib diberi alias).
 * Bawaan: METAR rutin (menit 00/30) saja, untuk verifikasi TAF. withSpeci: SPECI ikut, untuk pembanding validator.
 * all: semua jenis dan menit, untuk Data METAR dan Metar Doc.
 */
async function metarRelation({ withSpeci = false, all = false } = {}) {
  if (!(await hasVersions())) return 'database_metar'; // sebelum migration, satu baris per jam
  // Baris manual/impor CSV di menit lain tetap dihitung, sama seperti sebelum versi disimpan lengkap.
  const routine = "report_type = 'METAR' AND (EXTRACT(MINUTE FROM slot_at) IN (0, 30) OR source = 'MANUAL')";
  const where = all ? 'TRUE' : `slot_at IS NOT NULL AND (${withSpeci ? `${routine} OR report_type = 'SPECI'` : routine})`;
  return `(SELECT DISTINCT ON (station_icao, slot_at, report_type) * FROM database_metar
            WHERE ${where}
            ORDER BY station_icao, slot_at, report_type, ${NEWEST})`;
}

module.exports = { hasVersions, metarRelation, NEWEST };
