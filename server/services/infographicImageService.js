/**
 * infographicImageService.js — Pustaka gambar editor visual infografis.
 * File di uploads/infographics/library/. Kode slide hanya menyimpan "visual-asset:<nama file>";
 * saat render diganti data URI (rute /uploads tidak selalu terjangkau dari halaman, lihat docs/INFOGRAPHICS.md).
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const pool = require('../db');
const { EXT_MIME, httpError } = require('./infographicGroupService');

const LIBRARY_DIR = path.join(__dirname, '..', 'uploads', 'infographics', 'library');
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*\.(png|jpg|jpeg|webp)$/i;
const TOKEN_RE = /visual-asset:([A-Za-z0-9][A-Za-z0-9_.-]*)/g;
const EMPTY_IMAGE = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

function filePath(name) {
  return NAME_RE.test(String(name || '')) ? path.join(LIBRARY_DIR, name) : null;
}

/** Jenis file dari isinya (bukan dari nama/mimetype kiriman browser). */
function sniffExt(buf) {
  if (buf.length > 12) {
    if (buf.readUInt32BE(0) === 0x89504e47) return '.png';
    if (buf[0] === 0xff && buf[1] === 0xd8) return '.jpg';
    if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return '.webp';
  }
  return null;
}

function listImages() {
  if (!fs.existsSync(LIBRARY_DIR)) return [];
  return fs.readdirSync(LIBRARY_DIR)
    .filter((n) => NAME_RE.test(n))
    .map((name) => {
      const st = fs.statSync(path.join(LIBRARY_DIR, name));
      return { name, size: st.size, uploadedAt: st.mtime };
    })
    .sort((a, b) => b.uploadedAt - a.uploadedAt);
}

function saveImage(file) {
  const ext = file ? sniffExt(file.buffer) : null;
  if (!ext) throw httpError(400, 'Gambar harus berupa file PNG, JPG, atau WEBP.');
  const base = path.basename(file.originalname || 'gambar', path.extname(file.originalname || ''))
    .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).toLowerCase() || 'gambar';
  const name = `${base}-${crypto.randomBytes(4).toString('hex')}${ext}`;
  fs.mkdirSync(LIBRARY_DIR, { recursive: true });
  fs.writeFileSync(path.join(LIBRARY_DIR, name), file.buffer);
  return { name, size: file.buffer.length, uploadedAt: new Date() };
}

/** Hapus gambar; ditolak bila masih dipakai slide mana pun. */
async function removeImage(name) {
  const full = filePath(name);
  if (!full || !fs.existsSync(full)) throw httpError(404, 'Gambar tidak ditemukan.');
  const { rows } = await pool.query(
    'SELECT slide_name FROM infographic_templates WHERE POSITION($1 IN ejs_content) > 0 ORDER BY slide_name LIMIT 5',
    [`visual-asset:${name}`]
  );
  if (rows.length) throw httpError(409, `Gambar masih dipakai di slide: ${rows.map((r) => r.slide_name).join(', ')}.`);
  fs.unlinkSync(full);
}

/** Ganti semua "visual-asset:<nama>" di HTML hasil render menjadi data URI. File hilang → gambar kosong. */
function embedLibraryImages(html) {
  if (!String(html || '').includes('visual-asset:')) return html;
  const cache = new Map();
  return String(html).replace(TOKEN_RE, (all, name) => {
    if (!cache.has(name)) {
      const full = filePath(name);
      let uri = EMPTY_IMAGE;
      if (full && fs.existsSync(full)) {
        uri = `data:${EXT_MIME[path.extname(full).toLowerCase()]};base64,${fs.readFileSync(full).toString('base64')}`;
      }
      cache.set(name, uri);
    }
    return cache.get(name);
  });
}

module.exports = { filePath, listImages, saveImage, removeImage, embedLibraryImages };
