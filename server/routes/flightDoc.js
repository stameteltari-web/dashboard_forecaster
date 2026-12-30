const router = require('express').Router();
const pool = require('../db');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const axios = require('axios');
const multer = require('multer');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const auditLog = require('../utils/auditLog');
const { recordActivity } = require('../utils/productActivity');

// Riwayat arsip memakai id baris sebagai kunci; flight doc dirujuk lewat doc_key.
async function recordFlightActivity(req, docKey, opts) {
  try {
    const { rows } = await pool.query('SELECT id FROM database_flight_doc WHERE doc_key = $1', [docKey]);
    if (rows[0]) await recordActivity(req, { type: 'flight', key: rows[0].id, ...opts });
  } catch (err) {
    console.warn('[activity] flight skipped:', err.message);
  }
}
const { requireDate, handleRouteError } = require('../utils/security');
const {
  VALID_UTC_HOURS,
  DEFAULT_ASSET_CONFIGS,
  normalizeJamUtc,
  computeValidity,
  formatEnglishDocDate,
  buildFlightAssetUrls,
  parseN8nTafMetarResponse,
} = require('../utils/flightAssetHelper');
const {
  generateFlightDocPDF,
  generateFlightDocPreviewPDF,
} = require('../services/pdfService');
const { generateFlightDocDocxBuffer } = require('../services/docxService');
const dashboardProductsService = require('../services/dashboardProductsService');

const CACHE_DIR = path.join(__dirname, '..', 'uploads', 'atmos_cache');
const PDF_DIR = path.join(__dirname, '..', 'uploads', 'pdfs');
const ONE_HOUR_MS = 60 * 60 * 1000;

const uploadAsset = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp'];
    if (allowed.includes((file.mimetype || '').toLowerCase())) {
      cb(null, true);
    } else {
      cb(new Error('Format file harus berupa gambar (PNG, JPG, GIF, WEBP).'));
    }
  },
});

function isDocEditLocked(createdAt) {
  if (!createdAt) return false;
  return (Date.now() - new Date(createdAt).getTime()) > ONE_HOUR_MS;
}

function areAllAssetsOk(assetsArr) {
  return Array.isArray(assetsArr) && assetsArr.length > 0 && assetsArr.every((a) => a && a.status === 'ok');
}

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
}

async function getSettingsRow() {
  const { rows } = await pool.query('SELECT * FROM flight_doc_settings WHERE id = 1');
  if (rows.length > 0) {
    const row = rows[0];
    const assetConfigs = Array.isArray(row.asset_configs) && row.asset_configs.length > 0
      ? row.asset_configs
      : DEFAULT_ASSET_CONFIGS;
    return { ...row, asset_configs: assetConfigs };
  }
  return {
    default_flight_number: '',
    default_route_from: '',
    n8n_taf_metar_webhook_url: '',
    n8n_sigmet_webhook_url: '',
    n8n_asset_webhook_url: '',
    icao_barat: 'WAAA,WADD,WADL,WAHS,WALL,WALS,WAOO,WAWW,WATT,WICA,WIHH,WIII,WILL,WIPP,WARR',
    icao_timur: 'WATA,WATB,WATC,WATE,WATG,WATK,WATL,WATM,WATO,WATR,WATS,WATU,WATW',
    asset_configs: DEFAULT_ASSET_CONFIGS,
  };
}

async function resolveWebhookUrl(settingUrl, fallbackPattern, keyword = '') {
  if (settingUrl && settingUrl.trim()) return settingUrl.trim();
  // Fallback 1: Cek webhooks di Produk Dashboard (AdminDashboardProducts -> flight)
  try {
    const dpConfig = dashboardProductsService.getConfig();
    const flightCfg = dpConfig?.productSettings?.flight;
    if (flightCfg) {
      const list = Array.isArray(flightCfg.webhooks) ? flightCfg.webhooks : [];
      if (keyword) {
        const matched = list.find(
          (w) => w && w.active !== false && w.url && String(w.name || '').toLowerCase().includes(keyword.toLowerCase())
        );
        if (matched) return matched.url.trim();
      }
      if (flightCfg.webhookUrl && flightCfg.webhookUrl.trim()) {
        return flightCfg.webhookUrl.trim();
      }
    }
  } catch {
    // ignore
  }
  // Fallback 2: Tabel webhooks lama
  const { rows } = await pool.query(
    "SELECT url FROM webhooks WHERE name ILIKE $1 AND name NOT ILIKE '%gts%' AND name NOT ILIKE '%observer%' AND status = 'active' LIMIT 1",
    [fallbackPattern]
  );
  return rows.length > 0 ? rows[0].url : '';
}

async function fetchTtdForPerson(name) {
  if (!name) return '';
  const userRes = await pool.query(
    `SELECT ttd_path FROM admin_users
     WHERE UPPER(TRIM(COALESCE(display_name, username))) = UPPER(TRIM($1))
        OR UPPER(TRIM(username)) = UPPER(TRIM($1))
     LIMIT 1`,
    [name]
  );
  if (userRes.rows.length > 0 && userRes.rows[0].ttd_path) {
    return userRes.rows[0].ttd_path;
  }
  const { rows } = await pool.query(
    'SELECT ttd_path FROM forecasters WHERE UPPER(TRIM(name)) = UPPER(TRIM($1)) LIMIT 1',
    [name]
  );
  return rows.length > 0 ? (rows[0].ttd_path || '') : '';
}

async function buildPuppeteerPayload(body) {
  const tglId = body.tglId || body.date;
  const jamUtc = normalizeJamUtc(body.jamUtc);
  requireDate(tglId);

  const validity = computeValidity(jamUtc);
  const [shiftLeaderTtd, forecasterTtd] = await Promise.all([
    fetchTtdForPerson(body.shiftLeader),
    fetchTtdForPerson(body.forecaster),
  ]);

  const settings = await getSettingsRow();
  const assets = Array.isArray(body.assets) && body.assets.length > 0
    ? body.assets
    : buildFlightAssetUrls(tglId, jamUtc, settings.asset_configs);

  return {
    DATE_FORMATTED: formatEnglishDocDate(tglId),
    JAM_UTC: jamUtc,
    FLIGHT_NUMBER: body.flightNumber || '',
    ROUTE_FROM: body.routeFrom || '',
    VALID_DEPARTURE: body.validDeparture || validity.validDeparture,
    VALID_ARRIVAL: body.validArrival || validity.validArrival,
    SHIFT_LEADER: body.shiftLeader || '-',
    FORECASTER: body.forecaster || '-',
    SHIFT_LEADER_TTD_URL: shiftLeaderTtd,
    FORECASTER_TTD_URL: forecasterTtd,
    TAF_BARAT: body.tafBarat || '',
    TAF_TIMUR: body.tafTimur || '',
    METAR_BARAT: body.metarBarat || '',
    METAR_TIMUR: body.metarTimur || '',
    SIGMET: body.sigmet || '',
    ASSETS: assets,
  };
}

// GET /api/flight-doc/defaults
router.get('/defaults', requireAuth, async (req, res) => {
  try {
    const [settings, fcRes, recentRes] = await Promise.all([
      getSettingsRow(),
      pool.query(
        `SELECT id, COALESCE(display_name, username) AS name, nip, ttd_path
         FROM admin_users
         WHERE role = 'forecaster'
         ORDER BY COALESCE(display_name, username) ASC`
      ),
      pool.query(
        `SELECT doc_key, to_char(tgl_id, 'YYYY-MM-DD') as tgl_id, jam_utc,
                shift_leader, forecaster, pdf_file_path,
                (pdf_base64 IS NOT NULL AND pdf_base64 <> '') AS has_pdf_base64,
                (asset_pdf_base64 IS NOT NULL AND asset_pdf_base64 <> '') AS has_asset_pdf,
                created_at, updated_at
         FROM database_flight_doc
         ORDER BY updated_at DESC
         LIMIT 15`
      ),
    ]);

    const recent = recentRes.rows.map((r) => ({
      doc_key: r.doc_key,
      tgl_id: r.tgl_id,
      jam_utc: r.jam_utc,
      shift_leader: r.shift_leader,
      forecaster: r.forecaster,
      pdf_file_path: r.pdf_file_path,
      has_pdf: Boolean(r.pdf_file_path || r.has_pdf_base64),
      has_asset_pdf: Boolean(r.has_asset_pdf),
      is_editable: !isDocEditLocked(r.created_at),
      created_at: r.created_at,
      updated_at: r.updated_at,
    }));

    res.json({
      status: 'success',
      settings,
      forecasters: fcRes.rows,
      recent,
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// PUT /api/flight-doc/defaults (Admin only)
router.put('/defaults', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const {
      default_flight_number = '',
      default_route_from = '',
      n8n_taf_metar_webhook_url = '',
      n8n_sigmet_webhook_url = '',
      n8n_asset_webhook_url = '',
      icao_barat = '',
      icao_timur = '',
      asset_configs,
    } = req.body || {};

    const normalizedAssetConfigs = Array.isArray(asset_configs) && asset_configs.length > 0
      ? asset_configs
      : DEFAULT_ASSET_CONFIGS;

    const { rows } = await pool.query(
      `INSERT INTO flight_doc_settings (
        id, default_flight_number, default_route_from,
        n8n_taf_metar_webhook_url, n8n_sigmet_webhook_url, n8n_asset_webhook_url,
        icao_barat, icao_timur, asset_configs, updated_at
      ) VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, NOW())
      ON CONFLICT (id) DO UPDATE SET
        default_flight_number = EXCLUDED.default_flight_number,
        default_route_from = EXCLUDED.default_route_from,
        n8n_taf_metar_webhook_url = EXCLUDED.n8n_taf_metar_webhook_url,
        n8n_sigmet_webhook_url = EXCLUDED.n8n_sigmet_webhook_url,
        n8n_asset_webhook_url = EXCLUDED.n8n_asset_webhook_url,
        icao_barat = EXCLUDED.icao_barat,
        icao_timur = EXCLUDED.icao_timur,
        asset_configs = EXCLUDED.asset_configs,
        updated_at = NOW()
      RETURNING *`,
      [
        default_flight_number,
        default_route_from,
        n8n_taf_metar_webhook_url,
        n8n_sigmet_webhook_url,
        n8n_asset_webhook_url,
        icao_barat,
        icao_timur,
        JSON.stringify(normalizedAssetConfigs),
      ]
    );

    await auditLog(req, 'flight_doc.defaults.update');
    res.json({ status: 'success', settings: rows[0] });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /api/flight-doc/recall?tglId=YYYY-MM-DD&jamUtc=00
router.get('/recall', requireAuth, async (req, res) => {
  try {
    const { tglId, jamUtc = '00' } = req.query;
    requireDate(tglId);
    const jam = normalizeJamUtc(jamUtc);
    const docKey = `${tglId}_${jam}`;
    const settings = await getSettingsRow();

    const { rows } = await pool.query(
      `SELECT doc_key, to_char(tgl_id, 'YYYY-MM-DD') as tgl_id, jam_utc,
              valid_departure, valid_arrival, flight_number, route_from,
              taf_barat, taf_timur, metar_barat, metar_timur, sigmet,
              assets_json, shift_leader, forecaster, pdf_file_path,
              (asset_pdf_base64 IS NOT NULL AND asset_pdf_base64 <> '') AS has_asset_pdf,
              (pdf_base64 IS NOT NULL AND pdf_base64 <> '') AS has_pdf_base64,
              created_at, updated_at
       FROM database_flight_doc WHERE doc_key = $1`,
      [docKey]
    );

    if (rows.length === 0) {
      return res.json({
        exists: false,
        validity: computeValidity(jam),
        assets: buildFlightAssetUrls(tglId, jam, settings.asset_configs),
      });
    }

    const r = rows[0];
    res.json({
      exists: true,
      isEditLocked: isDocEditLocked(r.created_at),
      data: {
        docKey: r.doc_key,
        tglId: r.tgl_id,
        jamUtc: r.jam_utc,
        validDeparture: r.valid_departure,
        validArrival: r.valid_arrival,
        flightNumber: r.flight_number,
        routeFrom: r.route_from,
        tafBarat: r.taf_barat,
        tafTimur: r.taf_timur,
        metarBarat: r.metar_barat,
        metarTimur: r.metar_timur,
        sigmet: r.sigmet,
        assets: Array.isArray(r.assets_json) && r.assets_json.length > 0
          ? r.assets_json
          : buildFlightAssetUrls(tglId, jam, settings.asset_configs),
        shiftLeader: r.shift_leader,
        forecaster: r.forecaster,
        pdfFilePath: r.pdf_file_path,
        hasAssetPdf: Boolean(r.has_asset_pdf),
        hasPdf: Boolean(r.pdf_file_path || r.has_pdf_base64),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      },
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// POST /api/flight-doc/save
router.post('/save', requireAuth, async (req, res) => {
  try {
    const b = req.body || {};
    requireDate(b.tglId);
    const jam = normalizeJamUtc(b.jamUtc);
    const docKey = `${b.tglId}_${jam}`;
    const validity = computeValidity(jam);

    const existingRes = await pool.query(
      'SELECT doc_key, created_at, assets_json, asset_pdf_base64, pdf_file_path, pdf_base64 FROM database_flight_doc WHERE doc_key = $1',
      [docKey]
    );
    const existing = existingRes.rows[0] || null;

    if (existing && isDocEditLocked(existing.created_at)) {
      return res.status(403).json({
        status: 'error',
        message: 'Dokumen sudah melewati batas waktu edit (+1 jam sejak dibuat).',
      });
    }

    // Jika dokumen sudah ada dan seluruh asset sudah OK, asset dikunci;
    // jika asset belum OK semua, masih boleh diperbarui.
    const existingAssetsComplete = Boolean(existing && areAllAssetsOk(existing.assets_json));
    const assetsToSave = existingAssetsComplete
      ? existing.assets_json
      : (Array.isArray(b.assets) && b.assets.length > 0 ? b.assets : (existing?.assets_json || []));

    const { rows } = await pool.query(
      `INSERT INTO database_flight_doc (
        doc_key, tgl_id, jam_utc, valid_departure, valid_arrival,
        flight_number, route_from, taf_barat, taf_timur,
        metar_barat, metar_timur, sigmet, assets_json,
        shift_leader, forecaster, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,NOW())
      ON CONFLICT (doc_key) DO UPDATE SET
        valid_departure = EXCLUDED.valid_departure,
        valid_arrival = EXCLUDED.valid_arrival,
        flight_number = EXCLUDED.flight_number,
        route_from = EXCLUDED.route_from,
        taf_barat = EXCLUDED.taf_barat,
        taf_timur = EXCLUDED.taf_timur,
        metar_barat = EXCLUDED.metar_barat,
        metar_timur = EXCLUDED.metar_timur,
        sigmet = EXCLUDED.sigmet,
        assets_json = EXCLUDED.assets_json,
        shift_leader = EXCLUDED.shift_leader,
        forecaster = EXCLUDED.forecaster,
        updated_at = NOW()
      RETURNING *, (xmax = 0) AS inserted`,
      [
        docKey,
        b.tglId,
        jam,
        validity.validDeparture,
        validity.validArrival,
        b.flightNumber || '',
        b.routeFrom || '',
        b.tafBarat || '',
        b.tafTimur || '',
        b.metarBarat || '',
        b.metarTimur || '',
        b.sigmet || '',
        JSON.stringify(assetsToSave),
        b.shiftLeader || '',
        b.forecaster || '',
      ]
    );

    // Jika sebelumnya sudah memiliki asset_pdf_base64 atau pdf, perbarui PDF gabungan memakai asset_pdf_base64 tersimpan
    if (existing && (existing.asset_pdf_base64 || existing.pdf_base64 || existing.pdf_file_path)) {
      try {
        ensureDir(PDF_DIR);
        const fileName = `FLIGHT_DOC_${b.tglId}_${jam.replace(/:/g, '')}UTC.pdf`;
        const outputPath = path.join(PDF_DIR, fileName);
        const publicPath = `/uploads/pdfs/${fileName}`;
        const payload = await buildPuppeteerPayload({ ...b, assets: assetsToSave });
        const pdfResult = await generateFlightDocPDF(payload, outputPath, existingAssetsComplete ? (existing.asset_pdf_base64 || '') : '');
        await pool.query(
          'UPDATE database_flight_doc SET pdf_file_path = $1, asset_pdf_base64 = $2, pdf_base64 = $3, updated_at = NOW() WHERE doc_key = $4',
          [publicPath, pdfResult.assetPdfBase64, pdfResult.pdfBase64, docKey]
        );
      } catch (regenErr) {
        console.warn('[FLIGHT-DOC] Auto-refresh PDF after edit failed:', regenErr.message);
      }
    }

    await auditLog(req, 'flight_doc.save', { docKey, isEdit: Boolean(existing) });
    await recordActivity(req, {
      type: 'flight',
      row: rows[0],
      activity: existing ? 'update' : 'create',
      description: existing ? 'Isi dokumen diperbarui' : 'Dokumen dibuat',
      details: { docKey },
    });
    res.json({
      status: 'success',
      message: 'Flight Document berhasil disimpan',
      docKey: rows[0].doc_key,
      createdAt: rows[0].created_at,
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// POST /api/flight-doc/fetch-taf-metar
router.post('/fetch-taf-metar', requireAuth, async (req, res) => {
  try {
    const { tglId, jamUtc = '00' } = req.body || {};
    requireDate(tglId);
    const settings = await getSettingsRow();
    const webhookUrl = await resolveWebhookUrl(settings.n8n_taf_metar_webhook_url, '%taf%', 'taf');

    if (!webhookUrl) {
      return res.status(400).json({
        status: 'error',
        message: 'URL Webhook n8n TAF & METAR belum dikonfigurasi di Admin.',
      });
    }

    const response = await axios.post(
      webhookUrl,
      {
        type: 'taf_metar',
        date: tglId,
        jamUtc,
        webhook_key: process.env.N8N_SECRET_KEY || '',
      },
      { timeout: 30000 }
    );

    const parsed = parseN8nTafMetarResponse(response.data, settings.icao_barat, settings.icao_timur);
    res.json({ status: 'success', ...parsed });
  } catch (err) {
    console.error('[FLIGHT-DOC] fetch-taf-metar error:', err.message);
    res.status(502).json({
      status: 'error',
      message: `Gagal mengambil TAF & METAR dari n8n: ${err.message}`,
    });
  }
});

// POST /api/flight-doc/fetch-sigmet
router.post('/fetch-sigmet', requireAuth, async (req, res) => {
  try {
    const { tglId, jamUtc = '00' } = req.body || {};
    requireDate(tglId);
    const settings = await getSettingsRow();
    const webhookUrl = await resolveWebhookUrl(settings.n8n_sigmet_webhook_url, '%sigmet%', 'sigmet');

    if (!webhookUrl) {
      return res.status(400).json({
        status: 'error',
        message: 'URL Webhook n8n SIGMET belum dikonfigurasi di Admin.',
      });
    }

    const response = await axios.post(
      webhookUrl,
      {
        type: 'sigmet',
        date: tglId,
        jamUtc,
        webhook_key: process.env.N8N_SECRET_KEY || '',
      },
      { timeout: 30000 }
    );

    const payload = Array.isArray(response.data) ? (response.data[0] || {}) : (response.data || {});
    let sigmetText = '';
    if (typeof payload === 'string') {
      sigmetText = payload;
    } else if (Array.isArray(payload.sigmet || payload.SIGMET)) {
      sigmetText = (payload.sigmet || payload.SIGMET).join('\n');
    } else {
      sigmetText = payload.sigmet ?? payload.SIGMET ?? payload.text ?? payload.data ?? '';
    }

    res.json({ status: 'success', sigmet: String(sigmetText || '').trim() });
  } catch (err) {
    console.error('[FLIGHT-DOC] fetch-sigmet error:', err.message);
    res.status(502).json({
      status: 'error',
      message: `Gagal mengambil SIGMET dari n8n: ${err.message}`,
    });
  }
});

// POST /api/flight-doc/upload-asset (Manual replacement max 2MB for error asset)
router.post('/upload-asset', requireAuth, (req, res) => {
  uploadAsset.single('file')(req, res, (err) => {
    if (err) {
      const msg = err.code === 'LIMIT_FILE_SIZE'
        ? 'Ukuran file maksimal 2MB.'
        : (err.message || 'Gagal mengunggah file asset.');
      return res.status(400).json({ status: 'error', message: msg });
    }
    if (!req.file) {
      return res.status(400).json({ status: 'error', message: 'File gambar belum dipilih.' });
    }
    try {
      ensureDir(CACHE_DIR);
      const mime = (req.file.mimetype || '').toLowerCase();
      let ext = '.png';
      if (mime.includes('jpeg') || mime.includes('jpg')) ext = '.jpg';
      else if (mime.includes('gif')) ext = '.gif';
      else if (mime.includes('webp')) ext = '.webp';

      const fileName = `flight_manual_${crypto.randomBytes(8).toString('hex')}${ext}`;
      fs.writeFileSync(path.join(CACHE_DIR, fileName), req.file.buffer);

      res.json({
        status: 'success',
        cachedUrl: `/uploads/atmos_cache/${fileName}`,
      });
    } catch (writeErr) {
      handleRouteError(res, writeErr);
    }
  });
});

// POST /api/flight-doc/fetch-assets
router.post('/fetch-assets', requireAuth, async (req, res) => {
  try {
    const { tglId, jamUtc = '00', customAssets } = req.body || {};
    requireDate(tglId);
    const jam = normalizeJamUtc(jamUtc);
    ensureDir(CACHE_DIR);

    const settings = await getSettingsRow();
    const targets = Array.isArray(customAssets) && customAssets.length > 0
      ? customAssets
      : buildFlightAssetUrls(tglId, jam, settings.asset_configs);

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    async function fetchSingleAsset(item) {
      let origin = '';
      try {
        origin = new URL(item.url).origin;
      } catch {
        origin = '';
      }

      const reqConfig = {
        responseType: 'arraybuffer',
        timeout: 15000,
        maxRedirects: 5,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9,id;q=0.8',
          ...(origin ? { Referer: `${origin}/` } : {}),
        },
      };

      let lastErr;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          if (attempt > 0) await sleep(500);
          const attemptConfig = attempt === 0
            ? reqConfig
            : {
                // Percobaan ke-2 tanpa header browser/Referer (seperti HTTP Request default di n8n)
                responseType: 'arraybuffer',
                timeout: 15000,
                maxRedirects: 5,
              };
          const response = await axios.get(item.url, attemptConfig);
          const buf = Buffer.from(response.data);
          const contentType = response.headers['content-type'] || 'image/png';
          let ext = '.png';
          if (contentType.includes('jpeg') || contentType.includes('jpg') || item.url.endsWith('.jpeg')) ext = '.jpg';
          else if (contentType.includes('gif')) ext = '.gif';
          else if (contentType.includes('webp')) ext = '.webp';

          const hash = crypto.createHash('md5').update(item.url).digest('hex');
          const fileName = `flight_${hash}${ext}`;
          fs.writeFileSync(path.join(CACHE_DIR, fileName), buf);

          return {
            key: item.key,
            label: item.label,
            url: item.url,
            cachedUrl: `/uploads/atmos_cache/${fileName}`,
            status: 'ok',
          };
        } catch (err) {
          lastErr = err;
          const status = err.response?.status;
          console.warn(`[FLIGHT-DOC] fetch-asset axios attempt ${attempt + 1} failed:`, item.key, item.url, status || err.code || err.message);
          if (status !== 403 && status !== 429) break;
        }
      }

      // Fallback menggunakan native fetch (undici) tanpa header browser jika axios masih 403/429
      if (lastErr && (lastErr.response?.status === 403 || lastErr.response?.status === 429) && typeof fetch === 'function') {
        try {
          const fRes = await fetch(item.url, {
            method: 'GET',
            redirect: 'follow',
          });
          if (fRes.ok) {
            const arrBuf = await fRes.arrayBuffer();
            const buf = Buffer.from(arrBuf);
            const contentType = fRes.headers.get('content-type') || 'image/png';
            let ext = '.png';
            if (contentType.includes('jpeg') || contentType.includes('jpg') || item.url.endsWith('.jpeg')) ext = '.jpg';
            else if (contentType.includes('gif')) ext = '.gif';
            else if (contentType.includes('webp')) ext = '.webp';

            const hash = crypto.createHash('md5').update(item.url).digest('hex');
            const fileName = `flight_${hash}${ext}`;
            fs.writeFileSync(path.join(CACHE_DIR, fileName), buf);

            return {
              key: item.key,
              label: item.label,
              url: item.url,
              cachedUrl: `/uploads/atmos_cache/${fileName}`,
              status: 'ok',
            };
          }
          lastErr = new Error(`Request failed with status code ${fRes.status}`);
        } catch (fetchErr) {
          lastErr = fetchErr;
        }
      }

      console.error('[FLIGHT-DOC] fetch-asset failed:', {
        key: item.key,
        url: item.url,
        status: lastErr?.response?.status || null,
        error: lastErr?.message || 'Gagal memuat asset',
      });

      return {
        key: item.key,
        label: item.label,
        url: item.url,
        cachedUrl: '',
        status: 'error',
        error: lastErr?.message || 'Gagal memuat asset',
      };
    }

    const results = [];
    const BATCH_SIZE = 2;
    for (let i = 0; i < targets.length; i += BATCH_SIZE) {
      const batch = targets.slice(i, i + BATCH_SIZE);
      const batchRes = await Promise.all(batch.map(fetchSingleAsset));
      results.push(...batchRes);
      if (i + BATCH_SIZE < targets.length) {
        await sleep(150);
      }
    }

    // Fallback ke webhook n8n jika ada asset yang error & webhook n8n Asset dikonfigurasi
    const failedItems = results.filter((r) => r.status === 'error');
    if (failedItems.length > 0) {
      const n8nAssetUrl = await resolveWebhookUrl(settings.n8n_asset_webhook_url, '%asset%', 'asset');
      if (!n8nAssetUrl) {
        console.warn('[FLIGHT-DOC] n8n_asset_webhook_url belum dikonfigurasi, melewati fallback n8n.');
      } else {
        try {
          console.log('[FLIGHT-DOC] Calling n8n asset fallback:', n8nAssetUrl, 'failedCount:', failedItems.length);
          const n8nRes = await axios.post(
            n8nAssetUrl,
            {
              type: 'flight_assets',
              date: tglId,
              jamUtc: jam,
              webhook_key: process.env.N8N_SECRET_KEY || '',
              assets: failedItems.map((f) => ({ key: f.key, label: f.label, url: f.url })),
            },
            { timeout: 60000, maxBodyLength: Infinity, maxContentLength: Infinity }
          );

          const rawPayload = n8nRes.data;
          let returnedList = [];
          if (Array.isArray(rawPayload)) {
            if (rawPayload.length === 1 && Array.isArray(rawPayload[0]?.assets)) {
              returnedList = rawPayload[0].assets;
            } else if (rawPayload.length === 1 && Array.isArray(rawPayload[0]?.data)) {
              returnedList = rawPayload[0].data;
            } else {
              returnedList = rawPayload;
            }
          } else if (Array.isArray(rawPayload?.assets)) {
            returnedList = rawPayload.assets;
          } else if (Array.isArray(rawPayload?.data)) {
            returnedList = rawPayload.data;
          } else if (rawPayload?.data && Array.isArray(rawPayload.data.assets)) {
            returnedList = rawPayload.data.assets;
          } else if (rawPayload && typeof rawPayload === 'object' && (rawPayload.key || rawPayload.url || rawPayload.base64 || rawPayload.data)) {
            returnedList = [rawPayload];
          }

          const byKey = new Map();
          const byUrl = new Map();
          for (const rawItem of returnedList) {
            const item = rawItem?.json || rawItem;
            if (!item || typeof item !== 'object') continue;
            if (item.key) byKey.set(String(item.key).trim(), item);
            if (item.url) byUrl.set(String(item.url).trim(), item);
          }

          let recoveredCount = 0;
          for (let idx = 0; idx < results.length; idx++) {
            const cur = results[idx];
            if (cur.status !== 'error') continue;
            const match = byKey.get(cur.key) || byUrl.get(cur.url);
            if (!match) continue;

            const rawB64 =
              match.base64 ||
              match.data ||
              match.image ||
              match.file ||
              match.content ||
              match.binary?.data?.data ||
              '';
            if (!rawB64 || typeof rawB64 !== 'string') continue;

            let mime = match.contentType || match.mimeType || match.binary?.data?.mimeType || 'image/png';
            let pureB64 = rawB64.trim();
            const dataUriMatch = pureB64.match(/^data:([^;]+);base64,(.+)$/s);
            if (dataUriMatch) {
              mime = dataUriMatch[1];
              pureB64 = dataUriMatch[2];
            }

            const buf = Buffer.from(pureB64, 'base64');
            if (!buf || buf.length < 100) continue;

            let ext = '.png';
            if (mime.includes('jpeg') || mime.includes('jpg')) ext = '.jpg';
            else if (mime.includes('gif')) ext = '.gif';
            else if (mime.includes('webp')) ext = '.webp';

            const hash = crypto.createHash('md5').update(cur.url).digest('hex');
            const fileName = `flight_${hash}${ext}`;
            fs.writeFileSync(path.join(CACHE_DIR, fileName), buf);

            results[idx] = {
              key: cur.key,
              label: cur.label,
              url: cur.url,
              cachedUrl: `/uploads/atmos_cache/${fileName}`,
              status: 'ok',
              error: '',
            };
            recoveredCount++;
          }

          console.log('[FLIGHT-DOC] n8n asset fallback result:', {
            returnedCount: returnedList.length,
            recoveredCount,
            sampleKeys: returnedList[0] ? Object.keys(returnedList[0]?.json || returnedList[0]) : [],
          });
        } catch (n8nErr) {
          console.error('[FLIGHT-DOC] n8n asset fallback failed:', n8nErr.message, n8nErr.response?.status || '');
        }
      }
    }

    res.json({ status: 'success', assets: results });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// POST /api/flight-doc/preview-puppeteer
router.post('/preview-puppeteer', requireAuth, async (req, res) => {
  try {
    const b = req.body || {};
    const jam = normalizeJamUtc(b.jamUtc);
    const docKey = b.tglId ? `${b.tglId}_${jam}` : '';
    let existingAssetPdfBase64 = '';

    if (docKey && b.isEditMode) {
      const { rows } = await pool.query(
        'SELECT assets_json, asset_pdf_base64 FROM database_flight_doc WHERE doc_key = $1',
        [docKey]
      );
      if (rows.length > 0 && rows[0].asset_pdf_base64 && areAllAssetsOk(rows[0].assets_json)) {
        existingAssetPdfBase64 = rows[0].asset_pdf_base64;
      }
    }

    const payload = await buildPuppeteerPayload(b);
    const pdfDataUrl = await generateFlightDocPreviewPDF(payload, existingAssetPdfBase64);
    res.json({
      status: 'success',
      pdfDataUrl,
      fileName: `FLIGHT_DOC_${b.tglId}_${jam.replace(/:/g, '')}UTC_PREVIEW.pdf`,
    });
  } catch (err) {
    console.error('[FLIGHT-DOC] preview-puppeteer error:', err);
    res.status(500).json({ status: 'error', message: err.message || 'Gagal membuat preview Puppeteer' });
  }
});

// POST /api/flight-doc/generate-pdf
router.post('/generate-pdf', requireAuth, async (req, res) => {
  try {
    const b = req.body || {};
    requireDate(b.tglId);
    const jam = normalizeJamUtc(b.jamUtc);
    const docKey = `${b.tglId}_${jam}`;

    const existingRes = await pool.query(
      'SELECT created_at, asset_pdf_base64, pdf_base64, pdf_file_path, assets_json FROM database_flight_doc WHERE doc_key = $1',
      [docKey]
    );
    const existing = existingRes.rows[0] || null;

    // Tanpa baris tersimpan, UPDATE di bawah tidak menyimpan apa pun: tolak daripada melaporkan berhasil.
    if (!existing) {
      return res.status(409).json({ status: 'error', message: 'Dokumen belum disimpan. Simpan dahulu, lalu generate PDF.' });
    }

    if (isDocEditLocked(existing.created_at)) {
      if (existing.pdf_file_path || existing.pdf_base64) {
        return res.json({
          status: 'success',
          message: 'Menampilkan PDF tersimpan (dokumen terkunci > 1 jam)',
          pdfUrl: `/api/flight-doc/${encodeURIComponent(docKey)}/pdf`,
          fileName: `FLIGHT_DOC_${b.tglId}_${jam.replace(/:/g, '')}UTC.pdf`,
        });
      }
      return res.status(403).json({
        status: 'error',
        message: 'Dokumen sudah melewati batas waktu edit (+1 jam sejak dibuat).',
      });
    }

    ensureDir(PDF_DIR);
    const fileName = `FLIGHT_DOC_${b.tglId}_${jam.replace(/:/g, '')}UTC.pdf`;
    const outputPath = path.join(PDF_DIR, fileName);
    const publicPath = `/uploads/pdfs/${fileName}`;

    const existingAssetsComplete = Boolean(existing && areAllAssetsOk(existing.assets_json));
    const assetsToUse = existingAssetsComplete
      ? existing.assets_json
      : (Array.isArray(b.assets) && b.assets.length > 0 ? b.assets : existing?.assets_json);

    const payload = await buildPuppeteerPayload({ ...b, assets: assetsToUse });
    const existingAssetPdf = existingAssetsComplete ? (existing.asset_pdf_base64 || '') : '';
    const pdfResult = await generateFlightDocPDF(payload, outputPath, existingAssetPdf);

    await pool.query(
      'UPDATE database_flight_doc SET pdf_file_path = $1, asset_pdf_base64 = $2, pdf_base64 = $3, updated_at = NOW() WHERE doc_key = $4',
      [publicPath, pdfResult.assetPdfBase64, pdfResult.pdfBase64, docKey]
    );

    await auditLog(req, 'flight_doc.generate_pdf', { docKey, fileName });
    await recordFlightActivity(req, docKey, { activity: 'pdf', description: 'PDF dibuat', details: { fileName } });
    res.json({
      status: 'success',
      message: 'PDF Flight Document berhasil di-generate',
      pdfUrl: `/api/flight-doc/${encodeURIComponent(docKey)}/pdf`,
      fileName,
    });
  } catch (err) {
    console.error('[FLIGHT-DOC] generate-pdf error:', err);
    res.status(500).json({ status: 'error', message: err.message || 'Gagal generate PDF Flight Document' });
  }
});

// GET /api/flight-doc/:docKey/pdf (Langsung tampilkan PDF dari database / disk)
router.get('/:docKey/pdf', requireAuth, async (req, res) => {
  try {
    const { docKey } = req.params;
    const { rows } = await pool.query(
      `SELECT doc_key, to_char(tgl_id, 'YYYY-MM-DD') as tgl_id, jam_utc,
              valid_departure, valid_arrival, flight_number, route_from,
              taf_barat, taf_timur, metar_barat, metar_timur, sigmet,
              assets_json, shift_leader, forecaster, pdf_file_path,
              asset_pdf_base64, pdf_base64
       FROM database_flight_doc WHERE doc_key = $1`,
      [docKey]
    );

    if (rows.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Flight Document tidak ditemukan' });
    }

    const r = rows[0];
    const fileName = `FLIGHT_DOC_${r.tgl_id}_${String(r.jam_utc || '00').replace(/:/g, '')}UTC.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);

    if (r.pdf_base64) {
      return res.send(Buffer.from(r.pdf_base64, 'base64'));
    }

    if (r.pdf_file_path) {
      const diskPath = path.join(__dirname, '..', r.pdf_file_path.replace(/^\/+/, ''));
      if (fs.existsSync(diskPath)) {
        return res.sendFile(diskPath);
      }
    }

    // Fallback: generate on the fly from saved DB fields & store back
    ensureDir(PDF_DIR);
    const outputPath = path.join(PDF_DIR, fileName);
    const publicPath = `/uploads/pdfs/${fileName}`;
    const payload = await buildPuppeteerPayload({
      tglId: r.tgl_id,
      jamUtc: r.jam_utc,
      validDeparture: r.valid_departure,
      validArrival: r.valid_arrival,
      flightNumber: r.flight_number,
      routeFrom: r.route_from,
      tafBarat: r.taf_barat,
      tafTimur: r.taf_timur,
      metarBarat: r.metar_barat,
      metarTimur: r.metar_timur,
      sigmet: r.sigmet,
      assets: r.assets_json,
      shiftLeader: r.shift_leader,
      forecaster: r.forecaster,
    });
    const pdfResult = await generateFlightDocPDF(payload, outputPath, r.asset_pdf_base64 || '');
    await pool.query(
      'UPDATE database_flight_doc SET pdf_file_path = $1, asset_pdf_base64 = $2, pdf_base64 = $3 WHERE doc_key = $4',
      [publicPath, pdfResult.assetPdfBase64, pdfResult.pdfBase64, docKey]
    );

    return res.send(Buffer.from(pdfResult.pdfBase64, 'base64'));
  } catch (err) {
    console.error('[FLIGHT-DOC] get pdf error:', err);
    res.status(500).json({ status: 'error', message: err.message || 'Gagal memuat PDF Flight Document' });
  }
});

// POST /api/flight-doc/generate-docx
router.post('/generate-docx', requireAuth, async (req, res) => {
  try {
    const b = req.body || {};
    requireDate(b.tglId);
    const jam = normalizeJamUtc(b.jamUtc);
    const docKey = `${b.tglId}_${jam}`;

    const existingRes = await pool.query(
      'SELECT assets_json FROM database_flight_doc WHERE doc_key = $1',
      [docKey]
    );
    const existing = existingRes.rows[0] || null;
    const existingAssetsComplete = Boolean(existing && areAllAssetsOk(existing.assets_json));
    const assetsToUse = existingAssetsComplete
      ? existing.assets_json
      : (Array.isArray(b.assets) && b.assets.length > 0 ? b.assets : existing?.assets_json);

    const payload = await buildPuppeteerPayload({ ...b, assets: assetsToUse });
    const docxBuffer = await generateFlightDocDocxBuffer(payload);
    const fileName = `FLIGHT_DOC_${b.tglId}_${jam.replace(/:/g, '')}UTC.docx`;

    await auditLog(req, 'flight_doc.generate_docx', { docKey, fileName });
    await recordFlightActivity(req, docKey, { activity: 'download', description: 'DOCX diunduh', details: { format: 'docx', fileName } });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return res.send(docxBuffer);
  } catch (err) {
    console.error('[FLIGHT-DOC] generate-docx error:', err);
    res.status(500).json({ status: 'error', message: err.message || 'Gagal generate DOCX Flight Document' });
  }
});

// GET /api/flight-doc/:docKey/docx
router.get('/:docKey/docx', requireAuth, async (req, res) => {
  try {
    const { docKey } = req.params;
    const { rows } = await pool.query(
      `SELECT doc_key, to_char(tgl_id, 'YYYY-MM-DD') as tgl_id, jam_utc,
              valid_departure, valid_arrival, flight_number, route_from,
              taf_barat, taf_timur, metar_barat, metar_timur, sigmet,
              assets_json, shift_leader, forecaster
       FROM database_flight_doc WHERE doc_key = $1`,
      [docKey]
    );

    if (rows.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Flight Document tidak ditemukan' });
    }

    const r = rows[0];
    const payload = await buildPuppeteerPayload({
      tglId: r.tgl_id,
      jamUtc: r.jam_utc,
      validDeparture: r.valid_departure,
      validArrival: r.valid_arrival,
      flightNumber: r.flight_number,
      routeFrom: r.route_from,
      tafBarat: r.taf_barat,
      tafTimur: r.taf_timur,
      metarBarat: r.metar_barat,
      metarTimur: r.metar_timur,
      sigmet: r.sigmet,
      assets: r.assets_json,
      shiftLeader: r.shift_leader,
      forecaster: r.forecaster,
    });

    const docxBuffer = await generateFlightDocDocxBuffer(payload);
    const fileName = `FLIGHT_DOC_${r.tgl_id}_${String(r.jam_utc || '00').replace(/:/g, '')}UTC.docx`;

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return res.send(docxBuffer);
  } catch (err) {
    console.error('[FLIGHT-DOC] get docx error:', err);
    res.status(500).json({ status: 'error', message: err.message || 'Gagal memuat DOCX Flight Document' });
  }
});

module.exports = router;
