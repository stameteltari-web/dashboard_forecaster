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
      `SELECT id, form_id, slide_order, slide_name, ejs_content, dummy_data_json, is_active, created_at, updated_at
       FROM infographic_templates
       WHERE form_id = $1
       ORDER BY slide_order ASC, id ASC`,
      [form.id]
    );

    res.json({ status: 'success', data: rows, form });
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

    const ejsContent = typeof req.body.ejs_content === 'string' && req.body.ejs_content.length > 0
      ? req.body.ejs_content
      : DEFAULT_STARTER_EJS;

    let dummyData = form.sampleData || {};
    if (req.body.dummy_data_json !== undefined) {
      try {
        dummyData = parseDummyData(req.body.dummy_data_json);
      } catch (parseErr) {
        return res.status(400).json({ status: 'error', error: `JSON dummy data tidak valid: ${parseErr.message}` });
      }
    }

    const isActive = req.body.is_active !== undefined ? Boolean(req.body.is_active) : true;

    const orderRes = await pool.query(
      'SELECT COALESCE(MAX(slide_order), 0)::int + 1 AS next_order FROM infographic_templates WHERE form_id = $1',
      [form.id]
    );
    const nextOrder = orderRes.rows[0].next_order;

    const { rows } = await pool.query(
      `INSERT INTO infographic_templates (form_id, slide_order, slide_name, ejs_content, dummy_data_json, is_active)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6)
       RETURNING id, form_id, slide_order, slide_name, ejs_content, dummy_data_json, is_active, created_at, updated_at`,
      [form.id, nextOrder, slideName, ejsContent, JSON.stringify(dummyData), isActive]
    );

    await auditLog(req, 'infographic.slide.create', {
      formId: form.id,
      slideId: rows[0].id,
      slideName,
    });

    res.status(201).json({ status: 'success', data: rows[0] });
  } catch (err) {
    console.error('Error creating infographic slide:', err);
    res.status(500).json({ status: 'error', error: err.message });
  }
});

// PUT /api/infographics/slides/:id
router.put('/slides/:id', async (req, res) => {
  try {
    const slideId = Number(req.params.id);
    if (!Number.isInteger(slideId) || slideId <= 0) {
      return res.status(400).json({ status: 'error', error: 'ID slide tidak valid.' });
    }

    const existing = await pool.query('SELECT * FROM infographic_templates WHERE id = $1', [slideId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ status: 'error', error: 'Slide tidak ditemukan.' });
    }
    const current = existing.rows[0];

    const slideName = req.body.slide_name !== undefined
      ? String(req.body.slide_name).trim()
      : current.slide_name;

    if (!slideName) {
      return res.status(400).json({ status: 'error', error: 'Nama slide tidak boleh kosong.' });
    }

    const ejsContent = req.body.ejs_content !== undefined
      ? String(req.body.ejs_content)
      : current.ejs_content;

    let dummyData = current.dummy_data_json || {};
    if (req.body.dummy_data_json !== undefined) {
      try {
        dummyData = parseDummyData(req.body.dummy_data_json);
      } catch (parseErr) {
        return res.status(400).json({ status: 'error', error: `JSON dummy data tidak valid: ${parseErr.message}` });
      }
    }

    const isActive = req.body.is_active !== undefined
      ? Boolean(req.body.is_active)
      : current.is_active;

    const { rows } = await pool.query(
      `UPDATE infographic_templates
       SET slide_name = $1,
           ejs_content = $2,
           dummy_data_json = $3::jsonb,
           is_active = $4,
           updated_at = NOW()
       WHERE id = $5
       RETURNING id, form_id, slide_order, slide_name, ejs_content, dummy_data_json, is_active, created_at, updated_at`,
      [slideName, ejsContent, JSON.stringify(dummyData), isActive, slideId]
    );

    await auditLog(req, 'infographic.slide.update', {
      formId: current.form_id,
      slideId,
      slideName,
    });

    res.json({ status: 'success', data: rows[0] });
  } catch (err) {
    console.error('Error updating infographic slide:', err);
    res.status(500).json({ status: 'error', error: err.message });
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
      `SELECT id, form_id, slide_order, slide_name, ejs_content, dummy_data_json, is_active, created_at, updated_at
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

// POST /api/infographics/preview
router.post('/preview', async (req, res) => {
  const { ejsContent = '', dummyData = {}, formId = '' } = req.body || {};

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
    const html = ejs.render(
      String(ejsContent),
      {
        data: parsedData,
        computed,
        assets,
        formId,
      },
      {
        async: false,
        rmWhitespace: false,
      }
    );

    if (String(html).trim() === '') {
      return res.json({ ok: true, html: EMPTY_SLIDE_PLACEHOLDER, computed, empty: true });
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
