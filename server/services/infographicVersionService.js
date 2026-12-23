/**
 * infographicVersionService.js — Riwayat versi slide infografis (migration 036).
 * Baris terbaru = isi slide saat ini. Sebelum migration dijalankan, pencatatan dilewati dan simpan tetap berjalan.
 */
const crypto = require('crypto');
const pool = require('../db');

const MAX_VERSIONS = 20;
const SOURCES = ['visual', 'kode', 'pulihkan', 'impor'];

let ready = false;
async function isReady(db = pool) {
  if (ready) return true;
  const { rows } = await db.query("SELECT to_regclass('infographic_template_versions') IS NOT NULL AS t");
  ready = rows[0]?.t === true;
  return ready;
}

/** Sidik isi slide, untuk mendeteksi slide yang sudah diubah admin lain sejak dibuka. */
function contentRev(ejsContent) {
  return crypto.createHash('sha256').update(String(ejsContent || '')).digest('hex').slice(0, 16);
}

async function insertVersion(db, slide, source, user) {
  await db.query(
    `INSERT INTO infographic_template_versions
       (slide_id, version_no, slide_name, ejs_content, dummy_data_json, source, user_id, user_name)
     SELECT $1::int, COALESCE(MAX(version_no), 0) + 1, $2, $3, $4::jsonb, $5, $6, $7
     FROM infographic_template_versions WHERE slide_id = $1::int`,
    [slide.id, slide.slide_name, slide.ejs_content, JSON.stringify(slide.dummy_data_json || {}), source, user?.id || null, user?.name || null]
  );
}

/**
 * Catat simpan yang mengubah isi. before/after = baris infographic_templates. db = client transaksi pemanggil.
 * Isi lama yang belum pernah tercatat disimpan dulu sebagai versi 'awal', supaya bisa dipulihkan.
 */
async function recordChange(db, before, after, source, user) {
  if (!(await isReady(db))) return;
  const sameData = JSON.stringify(before.dummy_data_json || {}) === JSON.stringify(after.dummy_data_json || {});
  if (before.ejs_content === after.ejs_content && sameData) return;
  const { rows } = await db.query(
    'SELECT ejs_content FROM infographic_template_versions WHERE slide_id = $1 ORDER BY version_no DESC LIMIT 1',
    [before.id]
  );
  if (!rows[0] || rows[0].ejs_content !== before.ejs_content) await insertVersion(db, before, 'awal', null);
  await insertVersion(db, after, SOURCES.includes(source) ? source : 'kode', user);
  await db.query(
    `DELETE FROM infographic_template_versions
     WHERE slide_id = $1 AND version_no <= (SELECT MAX(version_no) FROM infographic_template_versions WHERE slide_id = $1) - $2`,
    [before.id, MAX_VERSIONS]
  );
}

async function listVersions(slideId) {
  const { rows } = await pool.query(
    `SELECT id, version_no, slide_name, source, user_name, created_at
     FROM infographic_template_versions WHERE slide_id = $1 ORDER BY version_no DESC`,
    [slideId]
  );
  return rows.map((r, i) => ({
    id: r.id, versionNo: r.version_no, slideName: r.slide_name, source: r.source, userName: r.user_name, createdAt: r.created_at, isCurrent: i === 0,
  }));
}

async function getVersion(slideId, versionId, db = pool) {
  const { rows } = await db.query(
    'SELECT id, version_no, slide_name, ejs_content, dummy_data_json, source, created_at FROM infographic_template_versions WHERE id = $1 AND slide_id = $2',
    [versionId, slideId]
  );
  return rows[0] || null;
}

module.exports = { MAX_VERSIONS, isReady, contentRev, recordChange, listVersions, getVersion };
