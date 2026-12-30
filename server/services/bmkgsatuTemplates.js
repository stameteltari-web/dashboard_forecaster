/**
 * Template isian Sinoptik BMKGSatu (tabel bmkgsatu_templates, migration 042).
 * Hanya bagian yang dinilai mata: cuaca, awan, keadaan tanah. Hasil alat ukur (angin, suhu, tekanan, hujan,
 * jarak pandang) sengaja ditolak supaya angka lama tidak terkirim lagi.
 */
const pool = require('../db');

const MAX_PER_OWNER = 100;
const fail = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const isAdmin = (user) => [user.role, ...(user.roles || [])].some((r) => r === 'admin' || r === 'superadmin');

/** Angka = jumlah isian berindeks (lapisan awan); 0 = satu nilai. */
const layered = (n, extra = {}) => ({ cloud_2: 0, jenis: n, jumlah: n, tinggi_dasar: n, arah: n, ...extra });
const PARTS = {
  cuaca: { present_weather_ww: 0, past_weather_w1: 0, past_weather_w2: 0 },
  langit: { cloud_cover_oktas_m: 0 },
  rendah: layered(3, { cloud_3: 0, CL: 0, NCL: 0, tinggi_puncak: 2, sudut: 2, da: 2 }),
  menengah: layered(2, { CM: 0, NCM: 0 }),
  tinggi: layered(2, { CH: 0, NCH: 0 }),
  tanah: { land_cond: 0 },
};

function readValue(value) {
  if (value == null || typeof value === 'boolean') return value ?? null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && /^[\d./-]{0,8}$/.test(value)) return value;
  throw fail(400, 'Isi template tidak valid.');
}

function readData(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw fail(400, 'Isi template wajib ada.');
  const data = {};
  for (const [part, spec] of Object.entries(PARTS)) {
    const source = input[part];
    if (!source || typeof source !== 'object') continue;
    data[part] = {};
    for (const [key, count] of Object.entries(spec)) {
      if (!count) data[part][key] = readValue(source[key]);
      else data[part][key] = Object.fromEntries(Array.from({ length: count }, (_, i) => [i, readValue(source[key]?.[i])]));
    }
  }
  if (!Object.keys(data).length) throw fail(400, 'Pilih minimal satu bagian untuk template.');
  return data;
}

async function isReady() {
  const { rows } = await pool.query("SELECT to_regclass('bmkgsatu_templates') IS NOT NULL AS ok");
  return rows[0].ok;
}

const toItem = (r) => ({ id: r.id, name: r.name, data: r.data, shared: r.is_shared, updatedBy: r.updated_by_name, updatedAt: r.updated_at });

async function listTemplates(user) {
  if (!await isReady()) return { ready: false, items: [] };
  const { rows } = await pool.query('SELECT * FROM bmkgsatu_templates WHERE is_shared OR owner_id = $1 ORDER BY is_shared, LOWER(name)', [user.id]);
  return { ready: true, items: rows.map(toItem) };
}

async function assertReady() {
  if (!await isReady()) throw fail(409, 'Template belum bisa disimpan: migration 042 belum dijalankan.');
}

/** Baris milik akun ini, atau template bersama bila admin. */
async function findEditable(user, id) {
  if (!/^\d{1,9}$/.test(String(id))) throw fail(400, 'ID template tidak valid.');
  const { rows } = await pool.query('SELECT * FROM bmkgsatu_templates WHERE id = $1 AND (is_shared OR owner_id = $2)', [id, user.id]);
  if (!rows.length) throw fail(404, 'Template tidak ditemukan.');
  if (rows[0].is_shared && !isAdmin(user)) throw fail(403, 'Template bersama hanya bisa diubah admin.');
  return rows[0];
}

async function saveTemplate(user, body) {
  await assertReady();
  const name = String(body?.name ?? '').trim();
  if (!name || name.length > 60) throw fail(400, 'Nama template wajib diisi, maksimal 60 karakter.');
  const by = user.display_name || user.username;
  try {
    if (body.id != null) {
      const row = await findEditable(user, body.id);
      const data = body.data === undefined ? row.data : readData(body.data);
      const { rows } = await pool.query(
        'UPDATE bmkgsatu_templates SET name = $2, data = $3, updated_by_name = $4, updated_at = NOW() WHERE id = $1 RETURNING *',
        [row.id, name, JSON.stringify(data), by],
      );
      return toItem(rows[0]);
    }
    const shared = body.shared === true;
    if (shared && !isAdmin(user)) throw fail(403, 'Template bersama hanya bisa dibuat admin.');
    const data = readData(body.data);
    const owner = shared ? null : user.id;
    const { rows: [{ n }] } = await pool.query('SELECT COUNT(*)::int AS n FROM bmkgsatu_templates WHERE owner_id IS NOT DISTINCT FROM $1', [owner]);
    if (n >= MAX_PER_OWNER) throw fail(400, `Maksimal ${MAX_PER_OWNER} template. Hapus yang tidak dipakai dulu.`);
    const { rows } = await pool.query(
      'INSERT INTO bmkgsatu_templates (owner_id, is_shared, name, data, updated_by_name) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [owner, shared, name, JSON.stringify(data), by],
    );
    return toItem(rows[0]);
  } catch (err) {
    if (err.code === '23505') throw fail(409, `Template "${name}" sudah ada. Pakai nama lain.`);
    throw err;
  }
}

async function deleteTemplate(user, id) {
  await assertReady();
  const row = await findEditable(user, id);
  await pool.query('DELETE FROM bmkgsatu_templates WHERE id = $1', [row.id]);
  return toItem(row);
}

module.exports = { listTemplates, saveTemplate, deleteTemplate, readData };
