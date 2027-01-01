/**
 * Gambar fenomena signifikan/regional untuk slide Dinamika Atmosfer infografis.
 * Aturan (kata kunci, pengecualian → sumber gambar): bawaan di config/infographicForms.js (`phenomenonImages`),
 * dapat diganti admin per form (`productSettings.<form>.phenomenonRules`).
 * Urutan sumber per fenomena: upload manual (per form + tanggal) → konfigurasi (aset/URL) → tanpa gambar.
 */
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const { getInfographicFormById } = require('../config/infographicForms');
const { matchPhenomena } = require('./infographicDataEnricher');
const { validateProxyUrl } = require('./assetProxyHelper');
const { getConfig } = require('../services/dashboardProductsService');

const UPLOAD_ROOT = path.join(__dirname, '../uploads/infographics');
const IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.webp'];
const REMOTE_TIMEOUT_MS = 8000;

const MAX_RULES = 20;
const MAX_KEYWORDS = 20;
const RULE_ID_RE = /^[a-z0-9][a-z0-9_-]{0,39}$/;

function cleanList(list) {
  const seen = new Set();
  const out = [];
  (Array.isArray(list) ? list : []).forEach((item) => {
    const text = String(item || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    const key = text.toLowerCase();
    if (text && !seen.has(key) && out.length < MAX_KEYWORDS) {
      seen.add(key);
      out.push(text);
    }
  });
  return out;
}

/**
 * Validasi aturan fenomena dari admin. id dipakai sebagai nama file upload, jadi dibatasi
 * huruf kecil/angka/-/_. Aturan tanpa kata kunci dibuang. Sumber gambar: aset ATAU url.
 */
function normalizePhenomenonRules(list) {
  if (!Array.isArray(list)) return null;
  const ids = new Set();
  const out = [];
  list.slice(0, MAX_RULES).forEach((raw) => {
    if (!raw || typeof raw !== 'object') return;
    const id = String(raw.id || '').trim().toLowerCase();
    if (!RULE_ID_RE.test(id) || ids.has(id)) return;
    const keywords = cleanList(raw.keywords);
    if (!keywords.length) return;
    ids.add(id);
    const asset = String(raw.image?.asset || '').trim().slice(0, 60);
    const url = String(raw.image?.url || '').trim().slice(0, 500);
    out.push({
      id,
      label: String(raw.label || id).replace(/\s+/g, ' ').trim().slice(0, 80) || id,
      keywords,
      excludeKeywords: cleanList(raw.excludeKeywords),
      image: asset ? { asset } : { url: /^https:\/\//i.test(url) ? url : '' },
      enabled: raw.enabled !== false,
    });
  });
  return out;
}

/** Aturan bawaan form (config/infographicForms.js). */
function getDefaultPhenomenonRules(formId) {
  const form = getInfographicFormById(formId);
  return Array.isArray(form?.phenomenonImages) ? form.phenomenonImages : [];
}

/**
 * Aturan aktif: pengaturan admin (productSettings.<form>.phenomenonRules) bila ada, selain itu bawaan.
 * Hanya form yang memang memakai gambar fenomena (punya aturan bawaan) yang bisa diatur.
 */
function getPhenomenonRules(formId) {
  const defaults = getDefaultPhenomenonRules(formId);
  if (!defaults.length) return [];
  let custom = null;
  try {
    custom = normalizePhenomenonRules(getConfig().productSettings?.[formId]?.phenomenonRules);
  } catch {
    custom = null;
  }
  return (custom || defaults).filter((rule) => rule.enabled !== false);
}

function getUploadDir(formId, tglId) {
  return path.join(UPLOAD_ROOT, formId, tglId);
}

function findUploadedImage(formId, tglId, phenomenonId) {
  if (!formId || !tglId || !phenomenonId) return '';
  const dir = getUploadDir(formId, tglId);
  let best = null;
  for (const ext of IMAGE_EXTS) {
    const file = path.join(dir, `${phenomenonId}${ext}`);
    try {
      const stat = fs.statSync(file);
      if (!best || stat.mtimeMs > best.mtimeMs) best = { ext, mtimeMs: stat.mtimeMs };
    } catch {
      // tidak ada
    }
  }
  if (!best) return '';
  return `/uploads/infographics/${formId}/${tglId}/${phenomenonId}${best.ext}?v=${Math.round(best.mtimeMs)}`;
}

const MIME_BY_EXT = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

/**
 * Gambar upload manual sebagai data URI. Disematkan langsung ke HTML slide agar tampil di preview
 * dashboard, ekspor PNG, dan sosmed tanpa bergantung pada rute /uploads (reverse proxy/host lain).
 * Cadangan: URL /uploads bila file gagal dibaca.
 */
function uploadedImageSrc(formId, tglId, phenomenonId) {
  const url = findUploadedImage(formId, tglId, phenomenonId);
  if (!url) return '';
  const rel = url.split('?')[0].replace(/^\/uploads\/infographics\//, '');
  const file = path.join(UPLOAD_ROOT, ...rel.split('/'));
  try {
    const mime = MIME_BY_EXT[path.extname(file).toLowerCase()] || 'image/png';
    return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
  } catch {
    return url;
  }
}

function removeUploadedImages(formId, tglId, phenomenonId) {
  const dir = getUploadDir(formId, tglId);
  for (const ext of IMAGE_EXTS) {
    try {
      fs.unlinkSync(path.join(dir, `${phenomenonId}${ext}`));
    } catch {
      // abaikan
    }
  }
}

async function checkRemoteImage(url) {
  try {
    await validateProxyUrl(url);
  } catch (err) {
    return { ok: false, reason: `URL ditolak: ${err.message}` };
  }
  try {
    const resp = await axios.get(url, {
      responseType: 'stream',
      timeout: REMOTE_TIMEOUT_MS,
      maxRedirects: 0,
      validateStatus: () => true,
    });
    const type = String(resp.headers['content-type'] || '').toLowerCase();
    if (resp.data && typeof resp.data.destroy === 'function') resp.data.destroy();
    if (resp.status < 200 || resp.status >= 300) return { ok: false, reason: `URL gagal diambil (HTTP ${resp.status})` };
    if (!type.startsWith('image/')) return { ok: false, reason: 'URL bukan gambar' };
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err.code === 'ECONNABORTED' ? 'URL tidak merespons (timeout)' : 'URL tidak dapat diakses' };
  }
}

/** Fenomena yang akan diberi gambar bila semua tersedia (meniru urutan di buildDinamikaPages). */
function neededPhenomena(points, rules) {
  const used = new Set();
  const needed = [];
  matchPhenomena(points, rules).forEach((entry) => {
    const id = entry.matches.find((m) => !used.has(m));
    if (id) {
      used.add(id);
      needed.push({ id, pointText: entry.text });
    }
  });
  return needed;
}

/**
 * @returns {Promise<{ images: Object<string,string>, missing: Array, available: Array<{ id, label, src, uploaded }> }>}
 *   images: { ruleId: url } siap dipakai template; missing: fenomena yang disebut tetapi gambarnya tidak ada;
 *   available: fenomena yang gambarnya ada, untuk dipotong ulang atau diganti dari dashboard
 *   (uploaded: berasal dari unggahan petugas, jadi bisa dihapus).
 */
async function resolvePhenomenonImages({ formId, tglId, points = [], assetRow = {}, checkRemote = true }) {
  const rules = getPhenomenonRules(formId);
  const images = {};
  const missing = [];
  const uploadedIds = new Set();
  if (!rules.length || !points.length) return { images, missing, available: [], rules };

  const ruleById = Object.fromEntries(rules.map((r) => [r.id, r]));
  const needed = neededPhenomena(points, rules);

  for (const { id, pointText } of needed) {
    const rule = ruleById[id];
    const uploaded = uploadedImageSrc(formId, tglId, id);
    if (uploaded) {
      images[id] = uploaded;
      uploadedIds.add(id);
      continue;
    }
    const assetKey = rule.image?.asset;
    const sourceUrl = assetKey ? String((assetRow || {})[assetKey] || '').trim() : String(rule.image?.url || '').trim();
    const base = { id, label: rule.label, pointText: String(pointText).slice(0, 180) };
    if (!sourceUrl) {
      missing.push({
        ...base,
        reason: assetKey ? `Aset "${assetKey}" kosong di Admin → Atmosfer Assets` : 'Gambar belum diatur di konfigurasi form',
      });
      continue;
    }
    if (checkRemote) {
      const check = await checkRemoteImage(sourceUrl);
      if (!check.ok) {
        missing.push({ ...base, reason: check.reason });
        continue;
      }
    }
    images[id] = `/api/assets/proxy?url=${encodeURIComponent(sourceUrl)}`;
  }
  const available = needed.filter(({ id }) => images[id]).map(({ id }) => ({ id, label: ruleById[id].label, src: images[id], uploaded: uploadedIds.has(id) }));
  return { images, missing, available, rules };
}

module.exports = {
  IMAGE_EXTS,
  getPhenomenonRules,
  getDefaultPhenomenonRules,
  normalizePhenomenonRules,
  getUploadDir,
  findUploadedImage,
  uploadedImageSrc,
  removeUploadedImages,
  resolvePhenomenonImages,
};
