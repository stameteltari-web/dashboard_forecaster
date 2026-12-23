const router = require('express').Router();
const ejs = require('ejs');
const fs = require('fs');
const path = require('path');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const auditLog = require('../utils/auditLog');
const {
  INFOGRAPHIC_FORMS,
  DEFAULT_STARTER_EJS,
  getInfographicFormById,
} = require('../config/infographicForms');
const { enrichInfographicData, buildInfographicAssets } = require('../utils/infographicDataEnricher');
const { getPhenomenonRules, resolvePhenomenonImages } = require('../utils/infographicPhenomena');
const multer = require('multer');
const groupSvc = require('../services/infographicGroupService');
const versionSvc = require('../services/infographicVersionService');
const imageSvc = require('../services/infographicImageService');
const { normalizeTheme } = require('../services/infographicRenderService');
const { buildTestData } = require('../config/infographicTestData');

// Kerangka slide baru untuk editor visual: templates/infographics/_starter/<nama>.ejs
const STARTERS = ['biru', 'putih', 'kosong'];
function readStarter(name) {
  return fs.readFileSync(path.join(__dirname, '..', 'templates', 'infographics', '_starter', `${name}.ejs`), 'utf8');
}

// Unggah gambar latar event & pustaka gambar editor visual (PNG/JPG/WEBP ≤ 4 MB).
const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (groupSvc.EXT_MIME[path.extname(file.originalname || '').toLowerCase()] || /^image\/(png|jpe?g|webp)$/i.test(file.mimetype || '')) {
      return cb(null, true);
    }
    const err = new Error('Format gambar harus PNG, JPG, atau WEBP.');
    err.statusCode = 400;
    return cb(err);
  },
});

/** Terima satu file "image"; file terlalu besar atau salah format → 400 dengan pesan yang jelas. */
function receiveImage(req, res, next) {
  uploadImage.single('image')(req, res, (err) => {
    if (!err) return next();
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'Ukuran gambar maksimal 4 MB.' : err.message;
    return res.status(400).json({ status: 'error', error: message });
  });
}

const SLIDE_COLUMNS = 'id, form_id, group_id, slide_order, slide_name, ejs_content, dummy_data_json, is_active, created_at, updated_at';
const SLIDE_COLUMNS_LEGACY = 'id, form_id, slide_order, slide_name, ejs_content, dummy_data_json, is_active, created_at, updated_at';
async function slideColumns() {
  return (await groupSvc.isReady()) ? SLIDE_COLUMNS : SLIDE_COLUMNS_LEGACY;
}

/** group_id dari body → id grup biasa milik form (kosong = grup bawaan). 400 bila bukan grup biasa form ini. */
async function resolveSlideGroupId(formId, rawGroupId) {
  if (!(await groupSvc.isReady())) return undefined;
  if (rawGroupId === undefined || rawGroupId === null || rawGroupId === '') return groupSvc.ensureDefaultGroup(formId);
  const gid = Number(rawGroupId);
  const { rows } = await pool.query(
    "SELECT id FROM infographic_groups WHERE id = $1 AND form_id = $2 AND kind = 'normal'",
    [gid, formId]
  );
  if (!rows[0]) throw groupSvc.httpError(400, 'Grup tujuan tidak valid (hanya grup biasa pada produk yang sama).');
  return rows[0].id;
}

function sendError(res, err, fallback) {
  const status = err.status || err.statusCode;
  if (status && status < 500) return res.status(status).json({ status: 'error', error: err.message });
  console.error(fallback, err);
  return res.status(500).json({ status: 'error', error: err.message || fallback });
}

const EMPTY_SLIDE_PLACEHOLDER = '<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0;width:1080px;height:1350px;display:flex;align-items:center;justify-content:center;background:#E6E7E8;font-family:Poppins,Arial,sans-serif;color:#1A499A;text-align:center}div{max-width:760px;font-size:34px;font-weight:600;line-height:1.4}small{display:block;margin-top:18px;font-size:24px;font-weight:400;color:#182168}</style></head><body><div>Slide ini kosong untuk data ini<small>Di arsip dashboard slide ini otomatis dilewati (mis. halaman Dinamika ke-N saat poinnya sedikit).</small></div></body></html>';

let cachedLogoDataUri = null;
function getBmkgLogoDataUri() {
  if (cachedLogoDataUri !== null) return cachedLogoDataUri;
  const logoPath = path.join(__dirname, '..', 'templates', 'bmkg-logo.png');
  if (fs.existsSync(logoPath)) {
    const buf = fs.readFileSync(logoPath);
    cachedLogoDataUri = `data:image/png;base64,${buf.toString('base64')}`;
  } else {
    cachedLogoDataUri = '';
  }
  return cachedLogoDataUri;
}

function parseDummyData(raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return {};
    const parsed = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Dummy data harus berupa objek JSON.');
    }
    return parsed;
  }
  return {};
}

function extractEjsErrorLine(message) {
  if (!message) return null;
  const match = String(message).match(/ejs:(\d+)/);
  return match ? Number(match[1]) : null;
}

// All routes require authenticated admin or superadmin
router.use(requireAuth, requireRole('admin'));

// GET /api/infographics/forms
router.get('/forms', async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        form_id,
        COUNT(*)::int AS slide_count,
        COUNT(*) FILTER (WHERE is_active = TRUE)::int AS active_count
      FROM infographic_templates
      GROUP BY form_id
    `);

    const countMap = new Map(rows.map((r) => [r.form_id, r]));
    const forms = INFOGRAPHIC_FORMS.map((form) => {
      const counts = countMap.get(form.id) || { slide_count: 0, active_count: 0 };
      return {
        ...form,
        slideCount: counts.slide_count,
        activeCount: counts.active_count,
      };
    });

    res.json({ status: 'success', data: forms });
  } catch (err) {
    console.error('Error fetching infographic forms:', err);
    res.status(500).json({ status: 'error', error: err.message });
  }
});

// GET /api/infographics/forms/:formId/slides
router.get('/forms/:formId/slides', async (req, res) => {
  try {
    const form = getInfographicFormById(req.params.formId);
    if (!form) {
      return res.status(404).json({ status: 'error', error: 'Form tidak ditemukan.' });
    }

    const { rows } = await pool.query(
      `SELECT ${await slideColumns()}
       FROM infographic_templates
       WHERE form_id = $1
       ORDER BY slide_order ASC, id ASC`,
      [form.id]
    );
    const groupsReady = await groupSvc.isReady();
    const groups = groupsReady ? await groupSvc.listGroups(form.id) : [];
    const defaultGroup = groups.find((g) => g.isDefault);
    const data = groupsReady
      ? rows.map((r) => ({ ...r, group_id: r.group_id || (defaultGroup ? defaultGroup.id : null) }))
      : rows;

    res.json({ status: 'success', data, form, groups, groupsReady });
  } catch (err) {
    console.error('Error fetching infographic slides:', err);
    res.status(500).json({ status: 'error', error: err.message });
  }
});

// POST /api/infographics/forms/:formId/slides
router.post('/forms/:formId/slides', async (req, res) => {
  try {
    const form = getInfographicFormById(req.params.formId);
    if (!form) {
      return res.status(404).json({ status: 'error', error: 'Form tidak ditemukan.' });
    }

    const slideName = String(req.body.slide_name || '').trim();
    if (!slideName) {
      return res.status(400).json({ status: 'error', error: 'Nama slide wajib diisi.' });
    }

    let ejsContent = DEFAULT_STARTER_EJS;
    if (typeof req.body.ejs_content === 'string' && req.body.ejs_content.length > 0) ejsContent = req.body.ejs_content;
    else if (STARTERS.includes(req.body.starter)) ejsContent = readStarter(req.body.starter);

    let dummyData = form.sampleData || {};
    if (req.body.dummy_data_json !== undefined) {
      try {
        dummyData = parseDummyData(req.body.dummy_data_json);
      } catch (parseErr) {
        return res.status(400).json({ status: 'error', error: `JSON dummy data tidak valid: ${parseErr.message}` });
      }
    }

    const isActive = req.body.is_active !== undefined ? Boolean(req.body.is_active) : true;
    const groupId = await resolveSlideGroupId(form.id, req.body.group_id);

    const orderRes = await pool.query(
      'SELECT COALESCE(MAX(slide_order), 0)::int + 1 AS next_order FROM infographic_templates WHERE form_id = $1',
      [form.id]
    );
    const nextOrder = orderRes.rows[0].next_order;

    const { rows } = groupId === undefined
      ? await pool.query(
        `INSERT INTO infographic_templates (form_id, slide_order, slide_name, ejs_content, dummy_data_json, is_active)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6)
         RETURNING ${SLIDE_COLUMNS_LEGACY}`,
        [form.id, nextOrder, slideName, ejsContent, JSON.stringify(dummyData), isActive]
      )
      : await pool.query(
        `INSERT INTO infographic_templates (form_id, slide_order, slide_name, ejs_content, dummy_data_json, is_active, group_id)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)
         RETURNING ${SLIDE_COLUMNS}`,
        [form.id, nextOrder, slideName, ejsContent, JSON.stringify(dummyData), isActive, groupId]
      );

    await auditLog(req, 'infographic.slide.create', {
      formId: form.id,
      slideId: rows[0].id,
      slideName,
    });

    res.status(201).json({ status: 'success', data: rows[0] });
  } catch (err) {
    sendError(res, err, 'Error creating infographic slide:');
  }
});

function parseSlideId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw groupSvc.httpError(400, 'ID slide tidak valid.');
  return id;
}

function requestUser(req) {
  return { id: req.user?.id, name: req.user?.display_name || req.user?.username || null };
}

// GET /api/infographics/slides/:id  (editor visual) → slide + form + data uji + sidik isi (content_rev)
router.get('/slides/:id', async (req, res) => {
  try {
    const slideId = parseSlideId(req.params.id);
    const { rows } = await pool.query(`SELECT ${await slideColumns()} FROM infographic_templates WHERE id = $1`, [slideId]);
    if (!rows[0]) throw groupSvc.httpError(404, 'Slide tidak ditemukan.');
    const form = getInfographicFormById(rows[0].form_id);
    res.json({
      status: 'success',
      data: { ...rows[0], content_rev: versionSvc.contentRev(rows[0].ejs_content) },
      form,
      testData: form ? buildTestData(form) : { ekstrem: {}, kosong: {} },
      versionsReady: await versionSvc.isReady(),
    });
  } catch (err) {
    sendError(res, err, 'Error fetching infographic slide:');
  }
});

// PUT /api/infographics/slides/:id
// base_rev (opsional) = content_rev saat slide dibuka; berbeda dari isi sekarang → 409. source: 'visual' | 'kode'.
router.put('/slides/:id', async (req, res) => {
  const db = await pool.connect();
  try {
    const slideId = parseSlideId(req.params.id);
    await db.query('BEGIN');
    const existing = await db.query('SELECT * FROM infographic_templates WHERE id = $1 FOR UPDATE', [slideId]);
    if (existing.rows.length === 0) throw groupSvc.httpError(404, 'Slide tidak ditemukan.');
    const current = existing.rows[0];
    if (req.body.base_rev && req.body.base_rev !== versionSvc.contentRev(current.ejs_content)) {
      throw groupSvc.httpError(409, 'Slide ini sudah diubah admin lain sejak Anda membukanya. Muat ulang halaman untuk melihat versi terbaru.');
    }

    const slideName = req.body.slide_name !== undefined
      ? String(req.body.slide_name).trim()
      : current.slide_name;

    if (!slideName) throw groupSvc.httpError(400, 'Nama slide tidak boleh kosong.');

    const ejsContent = req.body.ejs_content !== undefined
      ? String(req.body.ejs_content)
      : current.ejs_content;

    let dummyData = current.dummy_data_json || {};
    if (req.body.dummy_data_json !== undefined) {
      try {
        dummyData = parseDummyData(req.body.dummy_data_json);
      } catch (parseErr) {
        throw groupSvc.httpError(400, `JSON dummy data tidak valid: ${parseErr.message}`);
      }
    }

    const isActive = req.body.is_active !== undefined
      ? Boolean(req.body.is_active)
      : current.is_active;

    const groupsReady = await groupSvc.isReady();
    const groupId = groupsReady && req.body.group_id !== undefined
      ? await resolveSlideGroupId(current.form_id, req.body.group_id)
      : (groupsReady ? current.group_id : undefined);

    const { rows } = groupsReady
      ? await db.query(
        `UPDATE infographic_templates
         SET slide_name = $1, ejs_content = $2, dummy_data_json = $3::jsonb, is_active = $4,
             group_id = $6, updated_at = NOW()
         WHERE id = $5
         RETURNING ${SLIDE_COLUMNS}`,
        [slideName, ejsContent, JSON.stringify(dummyData), isActive, slideId, groupId]
      )
      : await db.query(
        `UPDATE infographic_templates
         SET slide_name = $1, ejs_content = $2, dummy_data_json = $3::jsonb, is_active = $4, updated_at = NOW()
         WHERE id = $5
         RETURNING ${SLIDE_COLUMNS_LEGACY}`,
        [slideName, ejsContent, JSON.stringify(dummyData), isActive, slideId]
      );

    await versionSvc.recordChange(db, current, rows[0], req.body.source, requestUser(req));
    await db.query('COMMIT');

    await auditLog(req, 'infographic.slide.update', {
      formId: current.form_id,
      slideId,
      slideName,
      ...(groupsReady && groupId !== current.group_id ? { groupId } : {}),
    });

    res.json({ status: 'success', data: { ...rows[0], content_rev: versionSvc.contentRev(rows[0].ejs_content) } });
  } catch (err) {
    await db.query('ROLLBACK').catch(() => {});
    sendError(res, err, 'Error updating infographic slide:');
  } finally {
    db.release();
  }
});

// ── Riwayat versi slide (migration 036) ─────────────────────────────────────

async function requireVersionsReady() {
  if (!(await versionSvc.isReady())) throw groupSvc.httpError(409, 'Riwayat versi butuh migration 036 (npm run db:migrate).');
}

// GET /api/infographics/slides/:id/versions
router.get('/slides/:id/versions', async (req, res) => {
  try {
    const slideId = parseSlideId(req.params.id);
    if (!(await versionSvc.isReady())) return res.json({ status: 'success', ready: false, data: [] });
    res.json({ status: 'success', ready: true, data: await versionSvc.listVersions(slideId) });
  } catch (err) {
    sendError(res, err, 'Error listing slide versions:');
  }
});

// GET /api/infographics/slides/:id/versions/:versionId
router.get('/slides/:id/versions/:versionId', async (req, res) => {
  try {
    await requireVersionsReady();
    const version = await versionSvc.getVersion(parseSlideId(req.params.id), Number(req.params.versionId) || 0);
    if (!version) throw groupSvc.httpError(404, 'Versi tidak ditemukan.');
    res.json({ status: 'success', data: version });
  } catch (err) {
    sendError(res, err, 'Error reading slide version:');
  }
});

// POST /api/infographics/slides/:id/versions/:versionId/restore → isi slide = versi itu (tercatat sebagai versi baru)
router.post('/slides/:id/versions/:versionId/restore', async (req, res) => {
  const db = await pool.connect();
  try {
    const slideId = parseSlideId(req.params.id);
    await requireVersionsReady();
    await db.query('BEGIN');
    const { rows: found } = await db.query('SELECT * FROM infographic_templates WHERE id = $1 FOR UPDATE', [slideId]);
    if (!found[0]) throw groupSvc.httpError(404, 'Slide tidak ditemukan.');
    const version = await versionSvc.getVersion(slideId, Number(req.params.versionId) || 0, db);
    if (!version) throw groupSvc.httpError(404, 'Versi tidak ditemukan.');
    const { rows } = await db.query(
      `UPDATE infographic_templates SET ejs_content = $1, dummy_data_json = $2::jsonb, updated_at = NOW()
       WHERE id = $3 RETURNING *`,
      [version.ejs_content, JSON.stringify(version.dummy_data_json || {}), slideId]
    );
    await versionSvc.recordChange(db, found[0], rows[0], 'pulihkan', requestUser(req));
    await db.query('COMMIT');
    await auditLog(req, 'infographic.slide.restore', {
      formId: rows[0].form_id, slideId, slideName: rows[0].slide_name, versionNo: version.version_no,
    });
    res.json({ status: 'success', data: { ...rows[0], content_rev: versionSvc.contentRev(rows[0].ejs_content) } });
  } catch (err) {
    await db.query('ROLLBACK').catch(() => {});
    sendError(res, err, 'Error restoring slide version:');
  } finally {
    db.release();
  }
});

// ── Pustaka gambar editor visual ────────────────────────────────────────────

router.get('/images', (req, res) => {
  try {
    res.json({ status: 'success', data: imageSvc.listImages() });
  } catch (err) {
    sendError(res, err, 'Error listing infographic images:');
  }
});

router.post('/images', receiveImage, async (req, res) => {
  try {
    if (!req.file) throw groupSvc.httpError(400, 'Pilih gambar dulu.');
    const image = imageSvc.saveImage(req.file);
    await auditLog(req, 'infographic.library.upload', { name: image.name, size: image.size });
    res.status(201).json({ status: 'success', data: image });
  } catch (err) {
    sendError(res, err, 'Error uploading infographic image:');
  }
});

router.get('/images/:name', (req, res) => {
  const full = imageSvc.filePath(req.params.name);
  if (!full || !fs.existsSync(full)) return res.status(404).json({ status: 'error', error: 'Gambar tidak ditemukan.' });
  res.set('Cache-Control', 'private, max-age=86400');
  return res.sendFile(full);
});

router.delete('/images/:name', async (req, res) => {
  try {
    await imageSvc.removeImage(req.params.name);
    await auditLog(req, 'infographic.library.delete', { name: req.params.name });
    res.json({ status: 'success' });
  } catch (err) {
    sendError(res, err, 'Error deleting infographic image:');
  }
});

// DELETE /api/infographics/slides/:id
router.delete('/slides/:id', async (req, res) => {
  const client = await pool.connect();
  try {
    const slideId = Number(req.params.id);
    if (!Number.isInteger(slideId) || slideId <= 0) {
      return res.status(400).json({ status: 'error', error: 'ID slide tidak valid.' });
    }

    await client.query('BEGIN');
    const delRes = await client.query(
      'DELETE FROM infographic_templates WHERE id = $1 RETURNING id, form_id, slide_name',
      [slideId]
    );

    if (delRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ status: 'error', error: 'Slide tidak ditemukan.' });
    }

    const deleted = delRes.rows[0];

    // Re-sequence remaining slides for this form
    await client.query(
      `WITH reordered AS (
        SELECT id, ROW_NUMBER() OVER (ORDER BY slide_order ASC, id ASC) AS new_order
        FROM infographic_templates
        WHERE form_id = $1
      )
      UPDATE infographic_templates t
      SET slide_order = r.new_order, updated_at = NOW()
      FROM reordered r
      WHERE t.id = r.id`,
      [deleted.form_id]
    );

    await client.query('COMMIT');

    await auditLog(req, 'infographic.slide.delete', {
      formId: deleted.form_id,
      slideId: deleted.id,
      slideName: deleted.slide_name,
    });

    res.json({ status: 'success', message: 'Slide berhasil dihapus.' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error deleting infographic slide:', err);
    res.status(500).json({ status: 'error', error: err.message });
  } finally {
    client.release();
  }
});

// PATCH /api/infographics/forms/:formId/reorder
router.patch('/forms/:formId/reorder', async (req, res) => {
  const client = await pool.connect();
  try {
    const form = getInfographicFormById(req.params.formId);
    if (!form) {
      return res.status(404).json({ status: 'error', error: 'Form tidak ditemukan.' });
    }

    const orderedIds = Array.isArray(req.body.orderedIds)
      ? req.body.orderedIds.map(Number).filter((id) => Number.isInteger(id) && id > 0)
      : [];

    if (orderedIds.length === 0) {
      return res.status(400).json({ status: 'error', error: 'orderedIds tidak valid.' });
    }

    await client.query('BEGIN');

    const { rows: existingRows } = await client.query(
      'SELECT id FROM infographic_templates WHERE form_id = $1',
      [form.id]
    );
    const existingSet = new Set(existingRows.map((r) => r.id));

    for (const id of orderedIds) {
      if (!existingSet.has(id)) {
        await client.query('ROLLBACK');
        return res.status(400).json({ status: 'error', error: `Slide ID ${id} bukan milik form ${form.id}.` });
      }
    }

    for (let i = 0; i < orderedIds.length; i += 1) {
      await client.query(
        'UPDATE infographic_templates SET slide_order = $1, updated_at = NOW() WHERE id = $2 AND form_id = $3',
        [i + 1, orderedIds[i], form.id]
      );
    }

    await client.query('COMMIT');

    await auditLog(req, 'infographic.slides.reorder', {
      formId: form.id,
      orderedIds,
    });

    const { rows: updatedSlides } = await pool.query(
      `SELECT ${await slideColumns()}
       FROM infographic_templates
       WHERE form_id = $1
       ORDER BY slide_order ASC, id ASC`,
      [form.id]
    );

    res.json({ status: 'success', data: updatedSlides });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error reordering infographic slides:', err);
    res.status(500).json({ status: 'error', error: err.message });
  } finally {
    client.release();
  }
});

// ── Grup infografis (migration 035) ─────────────────────────────────────────

async function requireGroupsReady(res) {
  if (await groupSvc.isReady()) return true;
  res.status(409).json({ status: 'error', error: 'Fitur grup infografis butuh migration 035 (npm run db:migrate).' });
  return false;
}

async function loadGroup(id) {
  const gid = Number(id);
  if (!Number.isInteger(gid) || gid <= 0) throw groupSvc.httpError(400, 'ID grup tidak valid.');
  const { rows } = await pool.query('SELECT * FROM infographic_groups WHERE id = $1', [gid]);
  if (!rows[0]) throw groupSvc.httpError(404, 'Grup tidak ditemukan.');
  return rows[0];
}

function cleanGroupName(raw) {
  const name = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!name) throw groupSvc.httpError(400, 'Nama grup wajib diisi.');
  if (name.length > 100) throw groupSvc.httpError(400, 'Nama grup maksimal 100 karakter.');
  return name;
}

async function checkBaseGroup(formId, baseGroupId) {
  if (baseGroupId === null || baseGroupId === undefined || baseGroupId === '') return null;
  const { rows } = await pool.query(
    "SELECT id FROM infographic_groups WHERE id = $1 AND form_id = $2 AND kind = 'normal'",
    [Number(baseGroupId), formId]
  );
  if (!rows[0]) throw groupSvc.httpError(400, 'Grup dasar harus grup biasa pada produk yang sama.');
  return rows[0].id;
}

function isUniqueViolation(err) {
  return err && err.code === '23505';
}

// GET /api/infographics/forms/:formId/groups
router.get('/forms/:formId/groups', async (req, res) => {
  try {
    const form = getInfographicFormById(req.params.formId);
    if (!form) return res.status(404).json({ status: 'error', error: 'Form tidak ditemukan.' });
    if (!(await requireGroupsReady(res))) return;
    res.json({ status: 'success', data: await groupSvc.listGroups(form.id) });
  } catch (err) {
    sendError(res, err, 'Error fetching infographic groups:');
  }
});

// POST /api/infographics/forms/:formId/groups  { name, kind: normal|event, baseGroupId? }
router.post('/forms/:formId/groups', async (req, res) => {
  try {
    const form = getInfographicFormById(req.params.formId);
    if (!form) return res.status(404).json({ status: 'error', error: 'Form tidak ditemukan.' });
    if (!(await requireGroupsReady(res))) return;
    const name = cleanGroupName(req.body?.name);
    const kind = req.body?.kind === 'event' ? 'event' : 'normal';
    await groupSvc.ensureDefaultGroup(form.id);
    const baseGroupId = kind === 'event'
      ? (await checkBaseGroup(form.id, req.body?.baseGroupId)) || (await groupSvc.ensureDefaultGroup(form.id))
      : null;
    const { rows: ord } = await pool.query(
      'SELECT COALESCE(MAX(sort_order), 0)::int + 1 AS n FROM infographic_groups WHERE form_id = $1',
      [form.id]
    );
    const { rows } = await pool.query(
      `INSERT INTO infographic_groups (form_id, name, kind, base_group_id, is_active, sort_order, background_json)
       VALUES ($1, $2, $3, $4, FALSE, $5, $6::jsonb) RETURNING id`,
      [form.id, name, kind, baseGroupId, ord[0].n,
        JSON.stringify(kind === 'event' ? { overlay: { color: '#1A499A', opacity: 0.35 }, slides: {} } : {})]
    );
    await auditLog(req, 'infographic.group.create', { formId: form.id, groupId: rows[0].id, name, kind });
    res.status(201).json({ status: 'success', data: await groupSvc.listGroups(form.id), groupId: rows[0].id });
  } catch (err) {
    if (isUniqueViolation(err)) return res.status(400).json({ status: 'error', error: 'Nama grup sudah dipakai pada produk ini.' });
    sendError(res, err, 'Error creating infographic group:');
  }
});

// PUT /api/infographics/groups/:id  { name?, isDefault?, eventEnabled?, baseGroupId?, overlay? }
router.put('/groups/:id', async (req, res) => {
  const client = await pool.connect();
  try {
    if (!(await requireGroupsReady(res))) return;
    const g = await loadGroup(req.params.id);
    const body = req.body || {};
    const name = body.name !== undefined ? cleanGroupName(body.name) : g.name;
    let baseGroupId = g.base_group_id;
    let isActive = g.is_active;
    const bg = groupSvc.parseBackground(g.background_json);

    if (g.kind === 'event') {
      if (body.baseGroupId !== undefined) baseGroupId = await checkBaseGroup(g.form_id, body.baseGroupId);
      if (body.eventEnabled !== undefined) isActive = Boolean(body.eventEnabled);
      if (body.overlay && typeof body.overlay === 'object') {
        bg.overlay = groupSvc.parseBackground({ overlay: { ...bg.overlay, ...body.overlay } }).overlay;
      }
      if (isActive && !bg.default && !Object.keys(bg.slides).length) {
        throw groupSvc.httpError(400, 'Unggah latar utama dulu sebelum mengaktifkan event.');
      }
    }
    if (body.isDefault === true && g.kind !== 'normal') {
      throw groupSvc.httpError(400, 'Grup event tidak bisa dijadikan bawaan.');
    }

    await client.query('BEGIN');
    if (body.isDefault === true && !g.is_default) {
      // Slide tanpa grup tetap di grup bawaan lama, lalu bawaan dipindah.
      await client.query(
        `UPDATE infographic_templates SET group_id = (
           SELECT id FROM infographic_groups WHERE form_id = $1 AND is_default = TRUE ORDER BY id LIMIT 1)
         WHERE form_id = $1 AND group_id IS NULL`,
        [g.form_id]
      );
      await client.query('UPDATE infographic_groups SET is_default = FALSE, updated_at = NOW() WHERE form_id = $1', [g.form_id]);
    }
    await client.query(
      `UPDATE infographic_groups
       SET name = $1, base_group_id = $2, is_active = $3, background_json = $4::jsonb,
           is_default = CASE WHEN $5 THEN TRUE ELSE is_default END, updated_at = NOW()
       WHERE id = $6`,
      [name, baseGroupId, isActive, JSON.stringify(bg), body.isDefault === true, g.id]
    );
    await client.query('COMMIT');
    await auditLog(req, 'infographic.group.update', {
      formId: g.form_id, groupId: g.id, name,
      ...(g.kind === 'event' ? { eventEnabled: isActive, baseGroupId } : {}),
      ...(body.isDefault === true ? { isDefault: true } : {}),
    });
    res.json({ status: 'success', data: await groupSvc.listGroups(g.form_id) });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (isUniqueViolation(err)) return res.status(400).json({ status: 'error', error: 'Nama grup sudah dipakai pada produk ini.' });
    sendError(res, err, 'Error updating infographic group:');
  } finally {
    client.release();
  }
});

// DELETE /api/infographics/groups/:id — grup biasa harus kosong; grup bawaan tidak bisa dihapus.
router.delete('/groups/:id', async (req, res) => {
  try {
    if (!(await requireGroupsReady(res))) return;
    const g = await loadGroup(req.params.id);
    if (g.is_default) throw groupSvc.httpError(400, 'Grup bawaan tidak bisa dihapus. Jadikan grup lain bawaan dulu.');
    if (g.kind === 'normal') {
      const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM infographic_templates WHERE group_id = $1', [g.id]);
      if (rows[0].n > 0) throw groupSvc.httpError(400, `Grup masih berisi ${rows[0].n} halaman. Pindahkan atau hapus halamannya dulu.`);
      const { rows: ev } = await pool.query('SELECT name FROM infographic_groups WHERE base_group_id = $1', [g.id]);
      if (ev.length) throw groupSvc.httpError(400, `Grup dipakai sebagai grup dasar event: ${ev.map((e) => e.name).join(', ')}.`);
    }
    await pool.query('DELETE FROM infographic_groups WHERE id = $1', [g.id]);
    if (g.kind === 'event') groupSvc.removeGroupDir(g.id);
    await auditLog(req, 'infographic.group.delete', { formId: g.form_id, groupId: g.id, name: g.name, kind: g.kind });
    res.json({ status: 'success', data: await groupSvc.listGroups(g.form_id) });
  } catch (err) {
    sendError(res, err, 'Error deleting infographic group:');
  }
});

// POST /api/infographics/groups/:id/background  multipart image (+ slideId opsional = latar khusus halaman)
router.post('/groups/:id/background', (req, res, next) => {
  receiveImage(req, res, (err) => {
    if (err) {
      const message = err.code === 'LIMIT_FILE_SIZE' ? 'Ukuran gambar latar maksimal 4 MB.' : err.message;
      return res.status(400).json({ status: 'error', error: message });
    }
    return next();
  });
}, async (req, res) => {
  try {
    if (!(await requireGroupsReady(res))) return;
    const g = await loadGroup(req.params.id);
    if (g.kind !== 'event') throw groupSvc.httpError(400, 'Latar belakang hanya untuk grup event.');
    if (!req.file) throw groupSvc.httpError(400, 'File gambar wajib diunggah.');
    let slideId = null;
    if (req.body?.slideId) {
      slideId = Number(req.body.slideId);
      const { rows } = await pool.query('SELECT id FROM infographic_templates WHERE id = $1 AND form_id = $2', [slideId, g.form_id]);
      if (!rows[0]) throw groupSvc.httpError(400, 'Halaman tidak ditemukan pada produk ini.');
    }
    const bg = groupSvc.parseBackground(g.background_json);
    const fileName = groupSvc.saveBackgroundFile(g.id, slideId, req.file);
    const old = slideId ? bg.slides[String(slideId)] : bg.default;
    if (slideId) bg.slides[String(slideId)] = fileName; else bg.default = fileName;
    await pool.query('UPDATE infographic_groups SET background_json = $1::jsonb, updated_at = NOW() WHERE id = $2', [JSON.stringify(bg), g.id]);
    if (old && old !== fileName) groupSvc.removeBackgroundFile(g.id, old);
    await auditLog(req, 'infographic.group.background_upload', { formId: g.form_id, groupId: g.id, slideId, size: req.file.size });
    res.json({ status: 'success', data: await groupSvc.listGroups(g.form_id) });
  } catch (err) {
    sendError(res, err, 'Error uploading group background:');
  }
});

// DELETE /api/infographics/groups/:id/background?slideId=  (tanpa slideId = latar utama)
router.delete('/groups/:id/background', async (req, res) => {
  try {
    if (!(await requireGroupsReady(res))) return;
    const g = await loadGroup(req.params.id);
    if (g.kind !== 'event') throw groupSvc.httpError(400, 'Latar belakang hanya untuk grup event.');
    const bg = groupSvc.parseBackground(g.background_json);
    const slideKey = req.query.slideId ? String(Number(req.query.slideId)) : null;
    const old = slideKey ? bg.slides[slideKey] : bg.default;
    if (slideKey) delete bg.slides[slideKey]; else bg.default = null;
    let isActive = g.is_active;
    if (!bg.default && !Object.keys(bg.slides).length) isActive = false;
    await pool.query(
      'UPDATE infographic_groups SET background_json = $1::jsonb, is_active = $2, updated_at = NOW() WHERE id = $3',
      [JSON.stringify(bg), isActive, g.id]
    );
    if (old) groupSvc.removeBackgroundFile(g.id, old);
    await auditLog(req, 'infographic.group.background_delete', { formId: g.form_id, groupId: g.id, slideId: slideKey });
    res.json({ status: 'success', data: await groupSvc.listGroups(g.form_id) });
  } catch (err) {
    sendError(res, err, 'Error deleting group background:');
  }
});

// GET /api/infographics/groups/:id/background-image?slideId=  → gambar (thumbnail di admin)
router.get('/groups/:id/background-image', async (req, res) => {
  try {
    if (!(await requireGroupsReady(res))) return;
    const g = await loadGroup(req.params.id);
    const bg = groupSvc.parseBackground(g.background_json);
    const file = req.query.slideId ? bg.slides[String(Number(req.query.slideId))] : bg.default;
    const full = file ? groupSvc.safeFile(g.id, file) : null;
    if (!full || !fs.existsSync(full)) return res.status(404).json({ status: 'error', error: 'Gambar latar tidak ada.' });
    res.set('Cache-Control', 'no-store');
    res.type(groupSvc.EXT_MIME[path.extname(full).toLowerCase()] || 'image/jpeg');
    fs.createReadStream(full).pipe(res);
  } catch (err) {
    sendError(res, err, 'Error reading group background:');
  }
});

// POST /api/infographics/preview
router.post('/preview', async (req, res) => {
  const { ejsContent = '', dummyData = {}, formId = '', eventGroupId = null, slideId = null, theme } = req.body || {};

  let parsedData = {};
  try {
    parsedData = parseDummyData(dummyData);
  } catch (jsonErr) {
    return res.json({
      ok: false,
      error: {
        type: 'JSON_ERROR',
        message: `Format Dummy JSON tidak valid: ${jsonErr.message}`,
        line: null,
      },
    });
  }

  const baseUrl = `${req.protocol}://${req.get('host')}`;
  let dbAssetRow = {};
  try {
    const assetRes = await pool.query('SELECT * FROM assets LIMIT 1');
    dbAssetRow = assetRes.rows[0] || {};
  } catch (err) {
    console.warn('[Infographics Preview] Failed to load assets table:', err.message);
  }

  const assets = buildInfographicAssets({
    assetRow: dbAssetRow,
    logoDataUri: getBmkgLogoDataUri(),
    baseUrl,
    overrides: parsedData.assets,
  });

  let computed = enrichInfographicData(formId, parsedData);
  const phenomenonRules = getPhenomenonRules(formId);
  if (phenomenonRules.length && Array.isArray(computed.dinamika_list) && computed.dinamika_list.length) {
    // Preview: tanpa cek jaringan; gambar uji bisa diisi lewat dummy assets.phenomena { id: url }.
    const tglMatch = String(parsedData.tgl_id || '').match(/^\d{4}-\d{2}-\d{2}/);
    const resolved = await resolvePhenomenonImages({
      formId,
      tglId: tglMatch ? tglMatch[0] : '',
      points: computed.dinamika_list,
      assetRow: dbAssetRow,
      checkRemote: false,
    });
    const dummyImages = parsedData.assets && typeof parsedData.assets.phenomena === 'object' ? parsedData.assets.phenomena : {};
    computed = enrichInfographicData(formId, parsedData, {
      phenomenonRules,
      phenomenonImages: { ...resolved.images, ...dummyImages },
    });
  }

  try {
    const html = imageSvc.embedLibraryImages(ejs.render(
      String(ejsContent),
      {
        data: parsedData,
        computed,
        assets,
        formId,
        theme: normalizeTheme(theme),
      },
      {
        async: false,
        rmWhitespace: false,
      }
    ));

    if (String(html).trim() === '') {
      return res.json({ ok: true, html: EMPTY_SLIDE_PLACEHOLDER, computed, empty: true });
    }
    // Preview grup event: latar event disisipkan seperti saat render arsip.
    if (eventGroupId && (await groupSvc.isReady())) {
      const { rows } = await pool.query("SELECT id, background_json FROM infographic_groups WHERE id = $1 AND kind = 'event'", [Number(eventGroupId)]);
      if (rows[0]) {
        const background = { groupId: rows[0].id, ...groupSvc.parseBackground(rows[0].background_json) };
        return res.json({ ok: true, html: groupSvc.applyEventBackground(html, background, slideId), computed });
      }
    }
    return res.json({ ok: true, html, computed });
  } catch (ejsErr) {
    return res.json({
      ok: false,
      error: {
        type: 'EJS_ERROR',
        message: ejsErr.message || 'Terjadi kesalahan saat merender template EJS.',
        line: extractEjsErrorLine(ejsErr.message),
      },
    });
  }
});

module.exports = router;
