/**
 * infographicGroupService.js — Grup infografis (migration 035).
 *
 * - Grup biasa (kind 'normal'): berisi halaman (slide). Aktif bila minimal 1 halamannya aktif.
 * - Grup event (kind 'event'): tanpa halaman sendiri; memakai halaman aktif grup dasar (base_group_id)
 *   dan hanya mengganti latar belakang (gambar dari admin + lapisan warna). Aktif bila is_active
 *   dan grup dasarnya aktif.
 * - Slide dengan group_id NULL (mis. hasil impor lama) dianggap milik grup bawaan.
 * - Sebelum migration 035 dijalankan, semua fungsi berperilaku seperti dulu (semua slide aktif, tanpa grup).
 */
const fs = require('fs');
const path = require('path');
const pool = require('../db');

const BG_ROOT = path.join(__dirname, '..', 'uploads', 'infographics', 'groups');
const BG_MIME = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/jpg': '.jpg', 'image/webp': '.webp' };
const EXT_MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const OVERLAY_COLORS = ['#1A499A', '#182168', '#FFFFFF', '#000000'];
const DEFAULT_OVERLAY = { color: '#1A499A', opacity: 0.35 };

let groupsReady = false;
async function isReady() {
  if (groupsReady) return true;
  const { rows } = await pool.query(
    `SELECT to_regclass('infographic_groups') IS NOT NULL AS t,
            EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'infographic_templates' AND column_name = 'group_id') AS c`
  );
  groupsReady = rows[0]?.t === true && rows[0]?.c === true;
  return groupsReady;
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  err.statusCode = status;
  return err;
}

function parseBackground(raw) {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const overlay = obj.overlay && typeof obj.overlay === 'object' ? obj.overlay : {};
  const color = OVERLAY_COLORS.includes(String(overlay.color || '').toUpperCase())
    ? String(overlay.color).toUpperCase()
    : DEFAULT_OVERLAY.color;
  const opacityNum = Number(overlay.opacity);
  const opacity = Number.isFinite(opacityNum) ? Math.min(0.9, Math.max(0, opacityNum)) : DEFAULT_OVERLAY.opacity;
  const slides = obj.slides && typeof obj.slides === 'object' && !Array.isArray(obj.slides) ? obj.slides : {};
  return {
    default: typeof obj.default === 'string' && obj.default ? obj.default : null,
    slides: Object.fromEntries(Object.entries(slides).filter(([, v]) => typeof v === 'string' && v)),
    overlay: { color, opacity },
  };
}

/** Pastikan produk punya grup bawaan (dibuat otomatis bila belum ada). */
async function ensureDefaultGroup(formId, db = pool) {
  const { rows } = await db.query(
    'SELECT id FROM infographic_groups WHERE form_id = $1 AND is_default = TRUE ORDER BY id LIMIT 1',
    [formId]
  );
  if (rows[0]) return rows[0].id;
  const ins = await db.query(
    `INSERT INTO infographic_groups (form_id, name, kind, is_default, sort_order)
     VALUES ($1, 'Utama', 'normal', TRUE, 1)
     ON CONFLICT (form_id, name) DO UPDATE SET is_default = TRUE, kind = 'normal', updated_at = NOW()
     RETURNING id`,
    [formId]
  );
  return ins.rows[0].id;
}

/** Semua grup satu produk + jumlah halaman & status aktif terhitung. */
async function listGroups(formId) {
  if (!(await isReady())) return [];
  // Grup bawaan dibuat otomatis hanya bila produk sudah punya slide (mis. slide hasil impor setelah migration).
  const { rows: has } = await pool.query(
    `SELECT EXISTS (SELECT 1 FROM infographic_groups WHERE form_id = $1) AS g,
            EXISTS (SELECT 1 FROM infographic_templates WHERE form_id = $1) AS s`,
    [formId]
  );
  if (!has[0].g && !has[0].s) return [];
  const defaultId = await ensureDefaultGroup(formId);
  const { rows: groups } = await pool.query(
    `SELECT id, form_id, name, kind, base_group_id, is_active, is_default, background_json, sort_order
     FROM infographic_groups WHERE form_id = $1 ORDER BY sort_order ASC, id ASC`,
    [formId]
  );
  const { rows: counts } = await pool.query(
    `SELECT COALESCE(group_id, $2) AS gid,
            COUNT(*)::int AS slide_count,
            COUNT(*) FILTER (WHERE is_active = TRUE)::int AS active_count
     FROM infographic_templates WHERE form_id = $1
     GROUP BY COALESCE(group_id, $2)`,
    [formId, defaultId]
  );
  const countMap = new Map(counts.map((c) => [c.gid, c]));
  const byId = new Map();
  const result = groups.map((g) => {
    const c = countMap.get(g.id) || { slide_count: 0, active_count: 0 };
    const item = {
      id: g.id,
      formId: g.form_id,
      name: g.name,
      kind: g.kind,
      baseGroupId: g.base_group_id,
      isDefault: g.is_default,
      eventEnabled: g.kind === 'event' ? g.is_active : null,
      slideCount: g.kind === 'event' ? 0 : c.slide_count,
      activeCount: g.kind === 'event' ? 0 : c.active_count,
      background: g.kind === 'event' ? parseBackground(g.background_json) : null,
      sortOrder: g.sort_order,
    };
    byId.set(g.id, item);
    return item;
  });
  result.forEach((g) => {
    if (g.kind === 'normal') {
      g.isActive = g.activeCount > 0;
    } else {
      const base = byId.get(g.baseGroupId);
      g.baseName = base ? base.name : null;
      g.activeCount = base && base.kind === 'normal' ? base.activeCount : 0;
      g.isActive = Boolean(g.eventEnabled && base && base.kind === 'normal' && base.activeCount > 0);
    }
  });
  return result;
}

/** Grup aktif untuk pemilih (dashboard, sosmed, Bandara). defaultId = pilihan awal. */
async function listActiveGroups(formId) {
  if (!(await isReady())) return { ready: false, groups: [], defaultId: null };
  const all = await listGroups(formId);
  const groups = all.filter((g) => g.isActive).map((g) => ({
    id: g.id,
    name: g.name,
    kind: g.kind,
    isDefault: g.isDefault,
    baseName: g.baseName || null,
    activeCount: g.activeCount,
  }));
  const def = groups.find((g) => g.isDefault) || groups[0] || null;
  return { ready: true, groups, defaultId: def ? def.id : null };
}

/**
 * Halaman yang dirender untuk satu produk + grup.
 * groupId kosong → grup bawaan bila aktif, selain itu grup aktif pertama.
 * Hasil: { slides: [{ id, slide_name, ejs_content }], group: {id,name,kind}|null, background|null }
 */
async function resolveRenderGroup(formId, groupId) {
  const selectSlides = `SELECT id, slide_name, ejs_content FROM infographic_templates
                        WHERE form_id = $1 AND is_active = TRUE`;
  if (!(await isReady())) {
    const { rows } = await pool.query(`${selectSlides} ORDER BY slide_order ASC, id ASC`, [formId]);
    return { slides: rows, group: null, background: null };
  }

  const { groups, defaultId } = await listActiveGroups(formId);
  let chosenId = null;
  if (groupId !== undefined && groupId !== null && groupId !== '') {
    chosenId = Number(groupId);
    if (!Number.isInteger(chosenId) || !groups.some((g) => g.id === chosenId)) {
      throw httpError(400, 'Grup infografis tidak ditemukan atau tidak aktif. Muat ulang lalu pilih grup lain.');
    }
  } else {
    chosenId = defaultId;
  }
  if (!chosenId) return { slides: [], group: null, background: null };

  const { rows: gRows } = await pool.query(
    'SELECT id, name, kind, base_group_id, background_json FROM infographic_groups WHERE id = $1',
    [chosenId]
  );
  const g = gRows[0];
  const slideGroupId = g.kind === 'event' ? g.base_group_id : g.id;
  const def = await ensureDefaultGroup(formId); // sudah ada (dibuat listGroups)
  const { rows: slides } = await pool.query(
    `${selectSlides} AND COALESCE(group_id, $2) = $3 ORDER BY slide_order ASC, id ASC`,
    [formId, def, slideGroupId]
  );
  return {
    slides,
    group: { id: g.id, name: g.name, kind: g.kind },
    background: g.kind === 'event' ? { groupId: g.id, ...parseBackground(g.background_json) } : null,
  };
}

// ── Latar belakang grup event ─────────────────────────────────────────────

function groupDir(groupId) {
  return path.join(BG_ROOT, String(Number(groupId)));
}

function safeFile(groupId, fileName) {
  if (!fileName || /[\\/]/.test(fileName)) return null;
  const full = path.join(groupDir(groupId), fileName);
  return full.startsWith(groupDir(groupId)) ? full : null;
}

function readImageDataUri(groupId, fileName) {
  const full = safeFile(groupId, fileName);
  if (!full || !fs.existsSync(full)) return null;
  const mime = EXT_MIME[path.extname(full).toLowerCase()] || 'image/jpeg';
  return `data:${mime};base64,${fs.readFileSync(full).toString('base64')}`;
}

function hexToRgb(hex) {
  const m = String(hex).replace('#', '').match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [26, 73, 154];
}

/** Slide baru menaruh warna dasar + semua ornamen di <div class="background">. */
const BACKGROUND_LAYER = /<div\b[^>]*\bclass=["'](?:[^"']*\s)?background(?:\s[^"']*)?["']/i;

/**
 * CSS latar event untuk satu halaman, atau '' bila tidak ada gambar.
 * hasLayer: seluruh isi .background diganti (ornamen disembunyikan). Slide lama tanpa .background: hanya latar body.
 */
function buildBackgroundCss(background, slideId, hasLayer) {
  if (!background) return '';
  const file = background.slides[String(slideId)] || background.default;
  const uri = file ? readImageDataUri(background.groupId, file) : null;
  if (!uri) return '';
  const [r, g, b] = hexToRgb(background.overlay.color);
  const a = background.overlay.opacity;
  const layer = a > 0 ? `linear-gradient(rgba(${r},${g},${b},${a}), rgba(${r},${g},${b},${a})), ` : '';
  const image = `background:${layer}url("${uri}") center / cover no-repeat !important;`;
  return hasLayer
    ? `<style data-event-bg>.background{${image}}.background>*{display:none !important;}</style>`
    : `<style data-event-bg>html,body{${image}}</style>`;
}

/** Sisipkan latar event ke HTML hasil render (setelah style template agar menang). */
function applyEventBackground(html, background, slideId) {
  if (!String(html || '').trim()) return html;
  const css = buildBackgroundCss(background, slideId, BACKGROUND_LAYER.test(html));
  if (!css) return html;
  return /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${css}</head>`) : `${css}${html}`;
}

function saveBackgroundFile(groupId, slideId, file) {
  const ext = BG_MIME[String(file.mimetype || '').toLowerCase()];
  if (!ext) throw httpError(400, 'Format gambar harus PNG, JPG, atau WEBP.');
  const dir = groupDir(groupId);
  fs.mkdirSync(dir, { recursive: true });
  const name = `${slideId ? `slide-${Number(slideId)}` : 'default'}-${Date.now()}${ext}`;
  fs.writeFileSync(path.join(dir, name), file.buffer);
  return name;
}

function removeBackgroundFile(groupId, fileName) {
  const full = safeFile(groupId, fileName);
  if (full && fs.existsSync(full)) fs.unlinkSync(full);
}

function removeGroupDir(groupId) {
  const dir = groupDir(groupId);
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
}

module.exports = {
  isReady,
  httpError,
  parseBackground,
  ensureDefaultGroup,
  listGroups,
  listActiveGroups,
  resolveRenderGroup,
  applyEventBackground,
  saveBackgroundFile,
  removeBackgroundFile,
  removeGroupDir,
  safeFile,
  OVERLAY_COLORS,
  EXT_MIME,
};
