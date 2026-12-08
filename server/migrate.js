const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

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

function getMimeType(filename) {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  return 'image/png';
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

async function run() {
  try {
    const migrationDir = path.join(__dirname, 'migrations');
    const migrationFiles = fs.readdirSync(migrationDir)
      .filter(file => file.endsWith('.sql'))
      .sort();

    for (const file of migrationFiles) {
      const sql = fs.readFileSync(path.join(migrationDir, file), 'utf8');
      await pool.query(sql);
      console.log(`Migration ${file} successful!`);
    }

    await seedForecasterTtds();
  } catch (err) {
    console.error('Migration failed:', err);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

run();
