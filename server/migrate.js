const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const { runMigrations, parseMigrationArgs } = require('./utils/migrationRunner');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

const TTD_FILE_MAP = [
  { username: 'ignatius.arco', file: 'arco.JPG' },
  { username: 'frengki.faot', file: 'Frengki.PNG' },
  { username: 'hede.uly', file: 'hede.jpg' },
  { username: 'helny.milla', file: 'helny.jpg' },
  { username: 'isabela.restu', file: 'Isabela.png' },
  { username: 'jeremmy.dethan', file: 'Jeremmy B Kezia Dethan, S.Tr.png' },
  { username: 'listy.aziza', file: 'Listy Aziza Kurnianingrum, S.Tr.Met..png' },
  { username: 'mery.angi', file: 'Mery Angi, S.Tr.png' },
  { username: 'nanik.tresnawati', file: 'Nanik.png' },
  { username: 'natalia.bajo', file: 'Natalia Ernesta Bajo, S.TP.jpeg' },
  { username: 'paulina.margaretha', file: 'paulina.jpeg' },
  { username: 'nonik.prianti', file: 'putu nonik.jpg' },
  { username: 'riris.helen', file: 'Riris.jpg' },
  { username: 'tulus.sianturi', file: 'Tulus Gabe Cahyo Sianturi, S.Tr.jpg' },
  { username: 'vitro.nurvandyanto', file: 'Vitro.png' },
  { username: 'ketut.wisnu', file: 'wisnu.png' },
  { username: 'yessie.puteri', file: 'Yessie.png' },
  { username: 'yuliana.parera', file: 'Yuliana Elisabeth Parera, S.Tr.Met.png' },
];

// NIP forecaster (diisi hanya bila kolom nip masih kosong; NIP yang sudah diubah lewat UI tidak ditimpa).
// helny.milla belum ada NIP-nya di data mana pun — isi lewat Admin → Users / Profil.
const NIP_MAP = [
  { username: 'frengki.faot',        nip: '19920224 201312 1 001' },
  { username: 'hede.uly',            nip: '19950402 201312 2 001' },
  { username: 'ignatius.arco',       nip: '19900421 201012 1 001' },
  { username: 'isabela.restu',       nip: '20010328 202403 2 001' },
  { username: 'jeremmy.dethan',      nip: '19950402 201312 2 001' },
  { username: 'ketut.wisnu',         nip: '19900815 200911 1 001' },
  { username: 'listy.aziza',         nip: '19950726 201601 2 001' },
  { username: 'mery.angi',           nip: '19850517 200502 2 001' },
  { username: 'muhammad.isro',       nip: '19981117 202204 1 002' },
  { username: 'nanik.tresnawati',    nip: '19900301 201012 2 001' },
  { username: 'natalia.bajo',        nip: '19921102 201210 2 001' },
  { username: 'nonik.prianti',       nip: '19890211 200911 2 001' },
  { username: 'paulina.margaretha',  nip: '19960224 201411 2 001' },
  { username: 'riris.helen',         nip: '19831014 200701 2 007' },
  { username: 'tulus.sianturi',      nip: '19930812 201312 1 001' },
  { username: 'vitro.nurvandyanto',  nip: '19990123 202204 1 001' },
  { username: 'yessie.puteri',       nip: '19890603 201012 2 001' },
  { username: 'yuliana.parera',      nip: '19810714 200502 2 010' },
];

function getMimeType(filename) {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  return 'image/png';
}

async function seedForecasterNips() {
  let filled = 0;
  for (const entry of NIP_MAP) {
    const res = await pool.query(
      `UPDATE admin_users SET nip = $1
       WHERE username = $2 AND (nip IS NULL OR TRIM(nip) = '')`,
      [entry.nip, entry.username]
    );
    filled += res.rowCount;
  }
  // Samakan tabel forecasters (dipakai PDF/infografis) dari admin_users, berdasarkan nama; hanya yang kosong.
  const fc = await pool.query(
    `UPDATE forecasters f SET nip = u.nip
     FROM admin_users u
     WHERE UPPER(TRIM(f.name)) = UPPER(TRIM(COALESCE(u.display_name, u.username)))
       AND (f.nip IS NULL OR TRIM(f.nip) = '')
       AND TRIM(COALESCE(u.nip, '')) <> ''`
  );
  console.log(`NIP seed check complete (${filled} akun & ${fc.rowCount} data forecaster diisi).`);
}

async function seedForecasterTtds() {
  const ttdDir = path.join(__dirname, 'templates', 'TTD');
  if (!fs.existsSync(ttdDir)) return;

  let updated = 0;
  for (const entry of TTD_FILE_MAP) {
    const filePath = path.join(ttdDir, entry.file);
    if (!fs.existsSync(filePath)) {
      console.warn(`TTD file not found, skipping: ${entry.file}`);
      continue;
    }

    const buf = fs.readFileSync(filePath);
    const dataUri = `data:${getMimeType(entry.file)};base64,${buf.toString('base64')}`;

    const userRes = await pool.query(
      `SELECT id, COALESCE(display_name, username) AS name, nip, ttd_path
       FROM admin_users WHERE username = $1 LIMIT 1`,
      [entry.username]
    );
    if (userRes.rows.length === 0) continue;

    const user = userRes.rows[0];
    // Preserve newer base64 TTD already uploaded via UI; replace NULL, empty, Drive URL, or /uploads/ path
    if (!user.ttd_path || !user.ttd_path.startsWith('data:')) {
      await pool.query('UPDATE admin_users SET ttd_path = $1 WHERE id = $2', [dataUri, user.id]);
      updated += 1;
    }

    const effectiveTtd = user.ttd_path && user.ttd_path.startsWith('data:') ? user.ttd_path : dataUri;
    const fcRes = await pool.query(
      'SELECT id, ttd_path FROM forecasters WHERE UPPER(TRIM(name)) = UPPER(TRIM($1)) LIMIT 1',
      [user.name]
    );
    if (fcRes.rows.length > 0) {
      if (!fcRes.rows[0].ttd_path || !fcRes.rows[0].ttd_path.startsWith('data:')) {
        await pool.query('UPDATE forecasters SET ttd_path = $1 WHERE id = $2', [effectiveTtd, fcRes.rows[0].id]);
      }
    } else {
      await pool.query(
        'INSERT INTO forecasters (name, nip, ttd_path) VALUES ($1, $2, $3)',
        [user.name, user.nip || null, effectiveTtd]
      );
    }
  }
  console.log(`TTD seed check complete (${updated} forecaster TTDs updated to DB base64).`);
}

// Penggunaan:
//   node migrate.js                     → jalankan migration yang belum tercatat di schema_migrations
//   node migrate.js --status            → tampilkan status tanpa menjalankan apa pun
//   node migrate.js --baseline          → (DB lama, pertama kali) tandai semua file sudah diterapkan
//   node migrate.js --baseline=<file>   → (DB lama, pertama kali) tandai sampai <file>, jalankan sisanya
async function run() {
  const opts = parseMigrationArgs();
  const client = await pool.connect();
  try {
    await runMigrations(client, opts);
    if (!opts.statusOnly) {
      await seedForecasterNips();
      await seedForecasterTtds();
    }
  } catch (err) {
    if (err.code === 'BASELINE_REQUIRED') {
      console.error(err.message);
    } else {
      console.error('Migration failed:', err);
    }
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

run();
