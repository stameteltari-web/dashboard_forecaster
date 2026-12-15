/**
 * Isi awal Revision History arsip (tabel product_activity_logs, migration 032) dari audit_logs yang sudah ada.
 *
 * Penggunaan (di folder server/, atau: docker compose exec portal_backend node scripts/backfill-product-activity.js):
 *   node scripts/backfill-product-activity.js             → tampilkan rencana saja (tidak menulis apa pun)
 *   node scripts/backfill-product-activity.js --jalankan  → tulis riwayat (satu transaksi)
 *
 * - Hanya membaca audit_logs; tidak mengubah tabel produk maupun audit_logs.
 * - Idempotent: tiap baris audit hanya dipakai sekali (kolom unik source_audit_id).
 * - Simpan pertama Harian/Mingguan/Bandara dianggap "dibuat" hanya bila berjarak ≤ 5 menit dari created_at
 *   barisnya (selain itu "diperbarui"), karena audit_logs baru ada sejak migration 006.
 * - Isi versi (snapshot) tidak tersedia untuk riwayat dari audit_logs.
 * - Setelah menulis, nomor versi per record diurutkan ulang menurut waktu.
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env'), quiet: true });
const { Pool } = require('pg');

const CREATE_WINDOW_MS = 5 * 60 * 1000;
const HMB_TABLES = { harian: 'database_harian', mingguan: 'database_prospek', bandara: 'database_bandara' };
const SAVE_ACTION_TYPE = { 'daily.save': 'harian', 'weekly.save': 'mingguan', 'bandara.save': 'bandara' };
const ACTIONS = [
  'daily.save', 'weekly.save', 'bandara.save', 'qc.approve', 'qc.update',
  'sosmed.publish', 'sosmed.send', 'sosmed.status', 'sosmed.callback',
  'pdf.generate', 'pdf.generate_puppeteer', 'infographic.png_export', 'infographic.zip_export',
  'aerodrome.save', 'aerodrome.end', 'aerodrome.delete',
  'flight_doc.save', 'flight_doc.generate_pdf', 'flight_doc.generate_docx',
  'nowcasting.create', 'nowcasting.update', 'nowcasting.delete', 'history.delete',
];

function dateKey(v) {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null;
}

async function loadRecords(client) {
  const rec = {};
  for (const [type, table] of Object.entries(HMB_TABLES)) {
    const { rows } = await client.query(`SELECT to_char(tgl_id, 'YYYY-MM-DD') AS k, created_at FROM ${table} WHERE tgl_id IS NOT NULL`);
    rec[type] = new Map(rows.map((r) => [r.k, r.created_at]));
  }
  const aero = await client.query('SELECT id::text AS k FROM database_aerodrome_warnings');
  rec.aerodrome = new Map(aero.rows.map((r) => [r.k, null]));
  const now = await client.query('SELECT id::text AS k FROM database_nowcasting');
  rec.nowcasting = new Map(now.rows.map((r) => [r.k, null]));
  const flight = await client.query('SELECT id::text AS k, doc_key FROM database_flight_doc');
  rec.flight = new Map(flight.rows.map((r) => [r.k, null]));
  rec.flightByDocKey = new Map(flight.rows.map((r) => [r.doc_key, r.k]));
  return rec;
}

/** Petakan satu baris audit → event riwayat (atau null bila tidak relevan / record tidak ada). */
function mapAudit(a, rec, seen) {
  const d = a.details || {};
  const ev = (type, key, activity, description, details = {}) => {
    if (!key || !rec[type] || !rec[type].has(String(key))) return null;
    return { type, key: String(key), activity, description, details };
  };
  const qcType = ['harian', 'mingguan', 'bandara', 'nowcasting'].includes(d.type) ? d.type : 'harian';

  switch (a.action) {
    case 'daily.save':
    case 'weekly.save':
    case 'bandara.save': {
      const type = SAVE_ACTION_TYPE[a.action];
      const key = dateKey(d.tglId);
      if (!key || !rec[type].has(key)) return null;
      const seenKey = `${type}:${key}`;
      let activity = 'update';
      if (!seen.has(seenKey)) {
        const rowCreated = rec[type].get(key);
        if (rowCreated && Math.abs(new Date(a.created_at) - new Date(rowCreated)) <= CREATE_WINDOW_MS) activity = 'create';
      }
      seen.add(seenKey);
      return ev(type, key, activity, activity === 'create' ? 'Dokumen dibuat' : 'Isi dokumen diperbarui');
    }
    case 'qc.approve':
      return ev(qcType, dateKey(d.tglId), 'qc', 'Status QC → QC PASS', { to: 'QC PASS' });
    case 'qc.update':
      return ev(qcType, dateKey(d.tglId), 'qc', `Status QC → ${d.status || '-'}`, { to: d.status || null });
    case 'sosmed.publish':
    case 'sosmed.send':
      return ev(d.type, dateKey(d.tglId), 'sosmed', 'Kirim ke sosmed dimulai', { to: 'Sending' });
    case 'sosmed.status':
    case 'sosmed.callback':
      return ev(d.type || 'harian', dateKey(d.tglId), 'sosmed', `Status sosmed: ${d.status || '-'}`, { to: d.status || null });
    case 'pdf.generate':
    case 'pdf.generate_puppeteer':
      return ev(d.type, dateKey(d.tglId), 'pdf', a.action === 'pdf.generate' ? 'PDF dibuat (Google Apps Script)' : 'PDF dibuat (Puppeteer)');
    case 'infographic.png_export':
    case 'infographic.zip_export': {
      if (!HMB_TABLES[d.type]) return null; // produk lain tidak menyimpan recordId di audit lama
      const fmt = a.action === 'infographic.png_export' ? 'png' : 'zip';
      return ev(d.type, dateKey(d.tglId), 'download', `${fmt.toUpperCase()} infografis diunduh`, { format: fmt });
    }
    case 'aerodrome.save': {
      const seenKey = `aerodrome:${d.id}`;
      const activity = seen.has(seenKey) ? 'update' : 'create';
      seen.add(seenKey);
      return ev('aerodrome', d.id, activity, activity === 'create'
        ? `${d.actionType === 'CANCEL' ? 'Pembatalan (CNL)' : 'Peringatan'} #${d.seqNo || '-'} diterbitkan`
        : 'Isi peringatan diperbarui');
    }
    case 'aerodrome.end':
      return ev('aerodrome', d.id, 'lifecycle', 'Peringatan diakhiri (ENDED)', { to: 'ENDED' });
    case 'flight_doc.save': {
      const id = rec.flightByDocKey.get(d.docKey);
      return ev('flight', id, d.isEdit ? 'update' : 'create', d.isEdit ? 'Isi dokumen diperbarui' : 'Dokumen dibuat', { docKey: d.docKey });
    }
    case 'flight_doc.generate_pdf':
      return ev('flight', rec.flightByDocKey.get(d.docKey), 'pdf', 'PDF dibuat');
    case 'flight_doc.generate_docx':
      return ev('flight', rec.flightByDocKey.get(d.docKey), 'download', 'DOCX diunduh', { format: 'docx' });
    case 'nowcasting.create':
      return ev('nowcasting', d.id, 'create', 'Dokumen dibuat');
    case 'nowcasting.update':
      return ev('nowcasting', d.id, 'update', 'Isi dokumen diperbarui');
    default:
      return null; // delete: record sudah tidak ada
  }
}

async function main() {
  const run = process.argv.includes('--jalankan');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();
  try {
    const exists = await client.query("SELECT to_regclass('product_activity_logs') IS NOT NULL AS ok");
    if (!exists.rows[0].ok) {
      console.error('Tabel product_activity_logs belum ada. Jalankan migration 032 terlebih dahulu (npm run db:migrate).');
      process.exitCode = 1;
      return;
    }

    const rec = await loadRecords(client);
    const { rows: audits } = await client.query(
      `SELECT a.id, a.user_id, a.username, a.action, a.details, a.created_at,
              COALESCE(u.display_name, u.username, a.username) AS user_name
         FROM audit_logs a LEFT JOIN admin_users u ON u.id = a.user_id
        WHERE a.action = ANY($1::text[])
          AND NOT EXISTS (SELECT 1 FROM product_activity_logs p WHERE p.source_audit_id = a.id)
        ORDER BY a.created_at ASC, a.id ASC`,
      [ACTIONS]
    );

    // Record yang sudah punya event 'create' dari aplikasi tidak diberi 'create' lagi.
    const { rows: created } = await client.query(
      "SELECT DISTINCT product_type || ':' || record_key AS k FROM product_activity_logs WHERE activity = 'create'"
    );
    const hasCreate = new Set(created.map((r) => r.k));
    const seen = new Set(hasCreate);

    const events = [];
    audits.forEach((a) => {
      const e = mapAudit(a, rec, seen);
      if (!e) return;
      if (e.activity === 'create' && hasCreate.has(`${e.type}:${e.key}`)) e.activity = 'update';
      if (e.activity === 'create') hasCreate.add(`${e.type}:${e.key}`);
      events.push({ ...e, audit: a });
    });

    const byActivity = {};
    events.forEach((e) => { byActivity[e.activity] = (byActivity[e.activity] || 0) + 1; });
    const keys = new Set(events.map((e) => `${e.type}:${e.key}`));
    console.log(`Baris audit_logs relevan yang belum dipakai: ${audits.length}`);
    console.log(`Event riwayat yang akan ditulis: ${events.length} untuk ${keys.size} record`);
    Object.entries(byActivity).forEach(([k, n]) => console.log(`  - ${k}: ${n}`));

    if (!run) {
      console.log('\nMode rencana: tidak ada yang ditulis. Tambahkan --jalankan untuk menulis.');
      return;
    }

    await client.query('BEGIN');
    for (const e of events) {
      await client.query(
        `INSERT INTO product_activity_logs
           (product_type, record_key, activity, user_id, user_name, description, details, source, source_audit_id, created_at)
         SELECT $1, $2, $3, u.id, $5, $6, $7, 'audit_log', $8, $9
           FROM (SELECT $4::int AS uid) x LEFT JOIN admin_users u ON u.id = x.uid
         ON CONFLICT (source_audit_id) DO NOTHING`,
        [e.type, e.key, e.activity, e.audit.user_id, e.audit.user_name || 'Sistem', e.description,
          JSON.stringify(e.details || {}), e.audit.id, e.audit.created_at]
      );
    }
    // Urutkan ulang nomor versi (create/update) per record menurut waktu.
    await client.query(`
      UPDATE product_activity_logs p SET version_no = r.rn
        FROM (
          SELECT id, ROW_NUMBER() OVER (PARTITION BY product_type, record_key ORDER BY created_at, id) AS rn
            FROM product_activity_logs WHERE activity IN ('create', 'update')
        ) r
       WHERE p.id = r.id AND p.version_no IS DISTINCT FROM r.rn`);
    await client.query('COMMIT');
    console.log(`\nSelesai: ${events.length} event ditulis.`);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Gagal:', err.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
