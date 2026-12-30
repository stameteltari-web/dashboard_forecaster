/**
 * Galat METAR/SPECI WATT yang masih perlu dikoreksi, untuk Papan Produksi dan penjadwal sync. Dihitung saat dibaca:
 * begitu koreksinya (COR) masuk, versi yang salah tidak lagi terbaca sehingga pemberitahuannya hilang sendiri.
 */
const pool = require('../db');
const { metarRelation } = require('./metarVersions');
const { evaluateMetarQuality } = require('./metarQuality');

const WINDOW_MS = 6 * 60 * 60 * 1000; // laporan yang lebih lama tidak diingatkan lagi
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const pad2 = (n) => String(n).padStart(2, '0');
const jam = (d) => `${pad2(d.getUTCHours())}.${pad2(d.getUTCMinutes())}`;

/** @returns {Promise<Array<{ type, sandi, slotAt: Date, jam, waktu, errors: string[] }>>} dari yang terbaru */
async function recentMetarErrors(now = new Date()) {
  const { rows } = await pool.query(
    `SELECT sandi_metar, observed_at, COALESCE(slot_at, observed_at) AS slot, report_type
       FROM ${await metarRelation({ all: true })} m
      WHERE station_icao = 'WATT' AND COALESCE(slot_at, observed_at) BETWEEN $1 AND $2
      ORDER BY slot DESC`,
    [new Date(now.getTime() - WINDOW_MS), now]
  );
  return rows.map((r) => {
    const slotAt = new Date(r.slot);
    const quality = evaluateMetarQuality(r.sandi_metar, r.observed_at);
    const errors = (quality?.issues || []).filter((i) => i.level === 'error').map((i) => i.message);
    if (r.report_type === 'METAR' && r.observed_at && +new Date(r.observed_at) !== +slotAt) {
      errors.unshift(`Jam di sandi tidak sama dengan jam pengirimannya di GTS (${jam(slotAt)} UTC).`);
    }
    return {
      type: r.report_type, sandi: r.sandi_metar.trim(), slotAt, jam: jam(slotAt), errors,
      waktu: `${HARI[slotAt.getUTCDay()]}, ${slotAt.getUTCDate()} ${BULAN[slotAt.getUTCMonth()]} ${jam(slotAt)} UTC`,
    };
  }).filter((r) => r.errors.length);
}

module.exports = { recentMetarErrors };
