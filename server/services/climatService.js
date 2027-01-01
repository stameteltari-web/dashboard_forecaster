/** CLIMAT: akses DB untuk laporan bulanan, nilai per tahun (data normal), dan petugas pengisi. */
const pool = require('../db');
const { PARAM_BULANAN, hitungClimat } = require('../utils/climat');

const KOLOM = PARAM_BULANAN.map((x) => x.id);
const ADMIN = `(u.role IN ('admin', 'superadmin') OR u.roles && ARRAY['admin', 'superadmin']::TEXT[])`;
const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });

let ready = false;
/** true bila migration 043 sudah dijalankan. */
async function isReady() {
  if (!ready) {
    const { rows } = await pool.query(
      "SELECT to_regclass('public.climat_petugas') IS NOT NULL AND to_regclass('public.climat_laporan') IS NOT NULL AND to_regclass('public.climat_nilai') IS NOT NULL AS ok"
    );
    ready = rows[0].ok;
  }
  return ready;
}

/** Dibaca dari DB, jadi pergantian petugas atau role langsung berlaku. */
async function getAkses(userId) {
  const petugas = (await isReady()) ? 'EXISTS (SELECT 1 FROM climat_petugas c WHERE c.user_id = u.id)' : 'FALSE';
  const { rows } = await pool.query(`SELECT ${ADMIN} AS admin, ${petugas} AS petugas FROM admin_users u WHERE u.id = $1`, [userId]);
  const a = rows[0] || {};
  return { isAdmin: a.admin === true, canEdit: a.admin === true || a.petugas === true };
}

async function listPetugas() {
  const { rows } = await pool.query(
    `SELECT u.id, COALESCE(u.display_name, u.username) AS name FROM climat_petugas c JOIN admin_users u ON u.id = c.user_id ORDER BY 2`
  );
  return rows;
}

/** Akun yang bisa dipilih: semua akun operasional. */
async function listCalonPetugas() {
  const { rows } = await pool.query(
    `SELECT u.id, COALESCE(u.display_name, u.username) AS name, u.division,
            EXISTS (SELECT 1 FROM climat_petugas c WHERE c.user_id = u.id) AS dipilih
       FROM admin_users u
      WHERE u.role IN ('forecaster', 'observer', 'teknisi') OR u.roles && ARRAY['forecaster', 'observer', 'teknisi']::TEXT[]
         OR EXISTS (SELECT 1 FROM climat_petugas c WHERE c.user_id = u.id)
      ORDER BY (u.division = 'OBSERVASI') DESC, 2`
  );
  return rows;
}

async function setPetugas(ids, adminId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT id FROM admin_users WHERE id = ANY($1::int[])', [ids]);
    if (rows.length !== ids.length) throw fail('Ada akun yang tidak ditemukan. Muat ulang halaman.');
    await client.query('DELETE FROM climat_petugas WHERE NOT (user_id = ANY($1::int[]))', [ids]);
    await client.query('INSERT INTO climat_petugas (user_id, added_by) SELECT x, $2 FROM unnest($1::int[]) AS x ON CONFLICT (user_id) DO NOTHING', [ids, adminId]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

const KOSONG = { jam: {}, koreksi: {}, koreksiBulanan: {}, opsi: {}, versi: 0, updatedBy: null, updatedAt: null };

async function getLaporan(bulan, db = pool, kunci = '') {
  const { rows } = await db.query(
    `SELECT data_jam AS jam, koreksi, koreksi_bulanan AS "koreksiBulanan", opsi, versi, updated_by_name AS "updatedBy", updated_at AS "updatedAt"
       FROM climat_laporan WHERE bulan = $1 ${kunci}`,
    [bulan]
  );
  return rows[0] || null;
}

/** Laporan tersimpan; bulan baru memakai periode normal dari laporan terakhir. */
async function bukaLaporan(bulan) {
  const lap = await getLaporan(bulan);
  if (lap) return lap;
  const { rows } = await pool.query(
    "SELECT opsi FROM climat_laporan WHERE opsi ? 'normalAwal' ORDER BY updated_at DESC LIMIT 1"
  );
  return { ...KOSONG, opsi: rows[0]?.opsi || {} };
}

async function listNilai(bulanKe, db = pool) {
  const { rows } = await db.query(
    `SELECT tahun, ${KOLOM.map((k) => `${k}::float8 AS ${k}`).join(', ')}, sumber FROM climat_nilai WHERE bulan = $1 ORDER BY tahun DESC`,
    [bulanKe]
  );
  return rows;
}

async function hitung(bulan, lap, db = pool) {
  return hitungClimat({ bulan, ...lap, nilaiTahunan: await listNilai(Number(bulan.slice(5, 7)), db) });
}

const upsertNilai = (db, v, sumber, userId) => db.query(
  `INSERT INTO climat_nilai (tahun, bulan, ${KOLOM.join(', ')}, sumber, updated_by)
   VALUES ($1, $2, ${KOLOM.map((_, i) => `$${i + 3}`).join(', ')}, $${KOLOM.length + 3}, $${KOLOM.length + 4})
   ON CONFLICT (tahun, bulan) DO UPDATE SET ${KOLOM.map((k) => `${k} = EXCLUDED.${k}`).join(', ')},
     sumber = EXCLUDED.sumber, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
  [v.tahun, v.bulan, ...KOLOM.map((k) => v[k] ?? null), sumber, userId]
);

/**
 * Simpan perubahan laporan; `ubah(lama)` mengembalikan bagian yang diganti. Baris dikunci supaya dua petugas tidak saling menimpa.
 * Nilai seksi 1 ikut dicatat di climat_nilai sebagai bahan data normal tahun berikutnya.
 */
async function simpanLaporan(bulan, user, versi, ubah) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('climat:' || $1))", [bulan]);
    const lama = (await getLaporan(bulan, client, 'FOR UPDATE')) || (await bukaLaporan(bulan));
    if (versi !== lama.versi) throw Object.assign(fail(`Laporan ini baru disimpan ${lama.updatedBy || 'petugas lain'}. Muat ulang sebelum menyimpan.`, 409), { code: 'VERSI' });
    const baru = { ...lama, ...ubah(lama) };
    const { rows: u } = await client.query('SELECT COALESCE(display_name, username) AS name FROM admin_users WHERE id = $1', [user.id]);
    await client.query(
      `INSERT INTO climat_laporan (bulan, data_jam, koreksi, koreksi_bulanan, opsi, updated_by, updated_by_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (bulan) DO UPDATE SET data_jam = $2, koreksi = $3, koreksi_bulanan = $4, opsi = $5, updated_by = $6, updated_by_name = $7,
         versi = climat_laporan.versi + 1, updated_at = NOW()`,
      [bulan, JSON.stringify(baru.jam), JSON.stringify(baru.koreksi), JSON.stringify(baru.koreksiBulanan), JSON.stringify(baru.opsi), user.id, u[0]?.name || null]
    );
    const { bulanan } = await hitung(bulan, baru, client);
    if (KOLOM.some((k) => bulanan.dipakai[k] !== null && bulanan.dipakai[k] !== undefined)) {
      await upsertNilai(client, { tahun: Number(bulan.slice(0, 4)), bulan: Number(bulan.slice(5, 7)), ...bulanan.dipakai }, 'laporan', user.id);
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** Simpan nilai manual; baris yang semua kolomnya kosong dihapus. Baris dari laporan hanya berubah lewat laporannya. */
async function simpanNilai(items, userId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: terkunci } = await client.query(
      `SELECT n.tahun, n.bulan FROM climat_nilai n JOIN unnest($1::int[], $2::int[]) AS t(tahun, bulan) ON n.tahun = t.tahun AND n.bulan = t.bulan WHERE n.sumber = 'laporan'`,
      [items.map((x) => x.tahun), items.map((x) => x.bulan)]
    );
    if (terkunci.length) throw fail(`Nilai tahun ${terkunci.map((x) => x.tahun).join(', ')} berasal dari laporan CLIMAT. Ubah lewat laporannya.`, 409);
    let dihapus = 0;
    for (const it of items) {
      if (KOLOM.every((k) => it[k] === null)) {
        dihapus += (await client.query('DELETE FROM climat_nilai WHERE tahun = $1 AND bulan = $2', [it.tahun, it.bulan])).rowCount;
      } else await upsertNilai(client, it, 'manual', userId);
    }
    await client.query('COMMIT');
    return { dihapus };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { fail, isReady, getAkses, listPetugas, listCalonPetugas, setPetugas, bukaLaporan, hitung, simpanLaporan, listNilai, simpanNilai };
