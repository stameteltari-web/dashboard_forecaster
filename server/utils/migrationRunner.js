/**
 * migrationRunner.js — menjalankan file SQL di server/migrations/ dengan pencatat.
 *
 * Setiap file yang sudah dijalankan dicatat di tabel schema_migrations sehingga
 * hanya dijalankan SATU kali. Sebelumnya semua file dijalankan ulang setiap migrate,
 * termasuk UPDATE/DELETE data yang menimpa perubahan dari UI admin.
 *
 * Database lama (sudah punya tabel aplikasi tetapi schema_migrations masih kosong)
 * tidak dijalankan otomatis: operator harus memilih baseline secara eksplisit
 * (lihat opsi `baseline` di runMigrations).
 */
const fs = require('fs');
const path = require('path');

const MIGRATION_DIR = path.join(__dirname, '..', 'migrations');

const CREATE_TRACKING_TABLE = `
  CREATE TABLE IF NOT EXISTS schema_migrations (
    filename TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    baseline BOOLEAN NOT NULL DEFAULT FALSE
  )
`;

function listMigrationFiles(dir = MIGRATION_DIR) {
  return fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
}

async function getAppliedSet(client) {
  const { rows } = await client.query('SELECT filename FROM schema_migrations');
  return new Set(rows.map((r) => r.filename));
}

async function isExistingDatabase(client) {
  const { rows } = await client.query("SELECT to_regclass('public.admin_users') IS NOT NULL AS exists");
  return rows[0].exists === true;
}

/**
 * @param {import('pg').PoolClient} client
 * @param {object} [opts]
 * @param {boolean|string} [opts.baseline] true = tandai semua file sebagai sudah dijalankan;
 *   string = tandai file sampai dan termasuk nama file tersebut. Hanya berlaku saat
 *   schema_migrations masih kosong.
 * @param {boolean} [opts.statusOnly] hanya tampilkan status, tidak menjalankan apa pun.
 * @param {string} [opts.dir] folder migration (untuk pengujian).
 * @param {(msg: string) => void} [opts.log]
 * @returns {Promise<{ applied: string[], baselined: string[], pending: string[] }>}
 */
async function runMigrations(client, opts = {}) {
  const log = opts.log || console.log;
  const dir = opts.dir || MIGRATION_DIR;
  const files = listMigrationFiles(dir);

  if (opts.statusOnly) {
    const hasTable = (await client.query("SELECT to_regclass('public.schema_migrations') IS NOT NULL AS exists")).rows[0].exists;
    const done = hasTable ? await getAppliedSet(client) : new Set();
    const pending = files.filter((f) => !done.has(f));
    files.forEach((f) => log(`${done.has(f) ? '[x]' : '[ ]'} ${f}`));
    log(`${pending.length} migration belum dijalankan.`);
    return { applied: [], baselined: [], pending };
  }

  await client.query(CREATE_TRACKING_TABLE);
  let done = await getAppliedSet(client);
  const baselined = [];

  if (done.size === 0 && (await isExistingDatabase(client))) {
    if (!opts.baseline) {
      const err = new Error(
        'Database sudah berisi tabel aplikasi tetapi schema_migrations masih kosong. ' +
        'Pilih baseline secara eksplisit agar migration lama tidak dijalankan ulang: ' +
        '`node migrate.js --baseline` (tandai semua file) atau ' +
        '`node migrate.js --baseline=<file_terakhir_yang_sudah_diterapkan.sql>`.'
      );
      err.code = 'BASELINE_REQUIRED';
      throw err;
    }
    const upTo = typeof opts.baseline === 'string' ? opts.baseline : null;
    if (upTo && !files.includes(upTo)) {
      throw new Error(`File baseline tidak ditemukan: ${upTo}`);
    }
    const toMark = upTo ? files.filter((f) => f <= upTo) : files;
    await client.query('BEGIN');
    try {
      for (const f of toMark) {
        await client.query(
          'INSERT INTO schema_migrations (filename, baseline) VALUES ($1, TRUE) ON CONFLICT (filename) DO NOTHING',
          [f]
        );
        baselined.push(f);
      }
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    }
    log(`Baseline: ${baselined.length} file ditandai sudah diterapkan (tidak dijalankan).`);
    done = await getAppliedSet(client);
  } else if (opts.baseline && done.size > 0) {
    log('Opsi baseline diabaikan karena schema_migrations sudah berisi data.');
  }

  const applied = [];
  for (const f of files) {
    if (done.has(f)) continue;
    const sql = fs.readFileSync(path.join(dir, f), 'utf8');
    await client.query('BEGIN');
    try {
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [f]);
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      e.message = `Migration ${f} gagal: ${e.message}`;
      throw e;
    }
    applied.push(f);
    log(`Migration ${f} berhasil.`);
  }

  if (applied.length === 0) log('Tidak ada migration baru.');
  return { applied, baselined, pending: [] };
}

/** Membaca argumen CLI: --baseline, --baseline=<file>, --status */
function parseMigrationArgs(argv = process.argv.slice(2)) {
  const opts = {};
  for (const arg of argv) {
    if (arg === '--status') opts.statusOnly = true;
    else if (arg === '--baseline') opts.baseline = true;
    else if (arg.startsWith('--baseline=')) opts.baseline = arg.slice('--baseline='.length);
  }
  return opts;
}

module.exports = { runMigrations, parseMigrationArgs, listMigrationFiles };
