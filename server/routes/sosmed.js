const router = require('express').Router();
const pool = require('../db');
const axios = require('axios');
const path = require('path');
const fs = require('fs');
const { getTableForType } = require('../utils/tableHelper');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const auditLog = require('../utils/auditLog');
const { recordActivity } = require('../utils/productActivity');
const { publishProduct } = require('../utils/realtimeEvents');
const { requireDate, normalizeStatus, STATUS_SOSMED, handleRouteError } = require('../utils/security');
const { publishArchiveInfographics, toIsoDateString } = require('../services/infographicRenderService');
const { resolveRenderGroup } = require('../services/infographicGroupService');
const { getPublicStorageStatus } = require('../services/publicStorage');
const { getConfig: getProductsConfig } = require('../services/dashboardProductsService');
const dispatchTracker = require('../services/sosmedDispatchTracker');
const { INFOGRAPHIC_FORMS } = require('../config/infographicForms');
const {
  PRODUCT_LABELS, CAPTION_KEYS, DEFAULT_CAPTIONS, DEFAULT_WA_CAPTION,
  buildCaptionVars, fillCaption, buildSosmedCaption,
} = require('../utils/sosmedCaption');
const { formatIndoRange } = require('../utils/infographicDataEnricher');

const N8N_WEBHOOK_URL = process.env.N8N_WEBHOOK_URL;

function requireWebhookSecret(req, res, next) {
  const expected = process.env.N8N_SECRET_KEY;
  if (!expected) return res.status(500).json({ status: 'error', error: 'N8N_SECRET_KEY not configured' });
  const provided = req.get('x-webhook-secret') || req.body.key;
  if (provided !== expected) return res.status(401).json({ status: 'error', error: 'Unauthorized' });
  next();
}

const SOSMED_PUBLISH_TYPES = new Set(['harian', 'mingguan', 'bandara', 'lewotobi', 'siaran-pers']);
// Kolom kunci record: Lewotobi dan Siaran Pers satu baris per terbitan (id), produk lain satu baris per tanggal.
const ID_KEYED_TYPES = new Set(['lewotobi', 'siaran-pers']);
const keyColumn = (type) => (ID_KEYED_TYPES.has(type) ? 'id' : 'tgl_id');

/** URL webhook sosmed: pengaturan produk (Admin → Produk Dashboard) → tabel webhooks (n8n aktif) → env. */
async function resolveSosmedWebhook(type, productSettings) {
  const fromProduct = String(productSettings?.[type]?.webhookUrl || '').trim();
  if (fromProduct) return fromProduct;
  const wh = await pool.query("SELECT url FROM webhooks WHERE name ILIKE '%n8n%' AND name NOT ILIKE '%gts%' AND name NOT ILIKE '%observer%' AND status = 'active' LIMIT 1");
  return wh.rows[0]?.url || N8N_WEBHOOK_URL || '';
}

const N8N_RESPONSE_TIMEOUT_MS = 90000;
// Batas tunggu callback n8n setelah webhook menjawab tanpa status / timeout. Lewat batas → 'Belum Dikonfirmasi'.
const CALLBACK_WAIT_MS = Math.max(1, parseInt(process.env.SOSMED_CALLBACK_WAIT_MINUTES || '5', 10) || 5) * 60 * 1000;
// Batas waktu render + unggah infografis sebelum webhook dipanggil.
const RENDER_BUDGET_MS = 5 * 60 * 1000;

/**
 * URL callback yang dikirim ke n8n. Harus bisa dijangkau n8n (domain publik):
 * SOSMED_CALLBACK_URL (lengkap) → PUBLIC_BASE_URL + /api/sosmed/publish-callback → null (callback tidak dipakai).
 */
function resolveCallbackUrl() {
  const explicit = String(process.env.SOSMED_CALLBACK_URL || '').trim();
  const base = String(process.env.PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
  const url = explicit || (base ? `${base}/api/sosmed/publish-callback` : '');
  if (!url) return null;
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return null;
    if (/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0|\[?::1\]?$)/i.test(u.hostname)) return null;
    return u.toString();
  } catch {
    return null;
  }
}

function mapN8nStatus(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'terkirim' || v === 'success' || v === 'sukses') return 'Terkirim';
  if (v === 'error' || v === 'gagal' || v === 'failed') return 'ERROR';
  return null;
}

/** Kirim payload ke n8n dan terjemahkan balasannya menjadi status sosmed. */
async function sendToN8n(webhookUrl, payload) {
  try {
    const res = await axios.post(webhookUrl, payload, {
      headers: { 'Content-Type': 'application/json' },
      timeout: N8N_RESPONSE_TIMEOUT_MS,
    });
    const body = Array.isArray(res.data) ? res.data[0] : res.data;
    const mapped = mapN8nStatus(body?.status);
    if (mapped === 'Terkirim') return { status: 'Terkirim' };
    if (mapped === 'ERROR') return { status: 'ERROR', detail: body?.pesan || body?.message || 'n8n melaporkan gagal' };
    return { status: 'Belum Dikonfirmasi', pending: true, detail: 'balasan n8n tanpa field status' };
  } catch (err) {
    const code = err.response?.status;
    // Webhook tidak terjangkau sama sekali → pasti belum diterima n8n.
    if (!err.response && ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ERR_INVALID_URL'].includes(err.code)) {
      return { status: 'ERROR', detail: `webhook tidak terjangkau (${err.code})` };
    }
    // Timeout / koneksi putus / gateway → n8n mungkin masih memproses.
    if (!err.response || [502, 503, 504, 522, 524].includes(code)) {
      return { status: 'Belum Dikonfirmasi', pending: true, detail: code ? `HTTP ${code}` : (err.code || err.message) };
    }
    return { status: 'ERROR', detail: `HTTP ${code}: ${err.response?.data?.pesan || err.response?.data?.message || err.message}` };
  }
}

// POST /api/sosmed/publish — alur baru (2026-12-13): user melihat infografis dulu, lalu menekan Kirim.
// Payload ke n8n: { produk, produk_label, tanggal, links[], caption, caption_source, send_id, callback_url, callback_token }.
// Status (2026-12-13):
//   1. RESPONSE n8n (maks. 90 detik) berisi { status: 'Terkirim' | 'ERROR' } → langsung dipakai.
//      HTTP 4xx/5xx non-gateway / webhook tidak terjangkau → ERROR.
//   2. Timeout / 502-504 / balasan tanpa status → tetap 'Sending' menunggu CALLBACK n8n
//      (POST callback_url { send_id, token, status, pesan }) maks. SOSMED_CALLBACK_WAIT_MINUTES (default 5).
//   3. Tidak ada callback sampai batas, atau callback_url tidak tersedia (portal belum publik) → 'Belum Dikonfirmasi'.
// Caption: AI (Gemini) dulu, bila gagal → caption manual acak dari Admin → Produk Dashboard.
router.post('/publish', requireAuth, async (req, res) => {
  const { type, groupId, recordId } = req.body || {};
  // Mode warna slide (biru/putih) yang dipilih di preview; hanya berlaku untuk slide yang mendukung.
  const theme = req.body?.theme === 'putih' ? 'putih' : 'biru';
  try {
    if (!SOSMED_PUBLISH_TYPES.has(type)) {
      return res.status(400).json({ status: 'error', error: 'Produk ini belum mendukung kirim sosmed.' });
    }
    const isLewotobi = type === 'lewotobi';
    const byId = ID_KEYED_TYPES.has(type);
    if (!byId) requireDate(req.body.tglId);
    else if (!/^\d{1,9}$/.test(String(recordId ?? ''))) return res.status(400).json({ status: 'error', error: 'Terbitan tidak valid.' });
    const key = byId ? String(recordId) : req.body.tglId;
    const keyCol = keyColumn(type);
    const table = getTableForType(type);
    const { rows } = await pool.query(`SELECT * FROM ${table} WHERE ${keyCol} = $1`, [key]);
    if (!rows.length) return res.status(404).json({ status: 'error', error: byId ? 'Terbitan tidak ditemukan.' : 'Data tanggal ini tidak ditemukan.' });
    const row = rows[0];
    const tglId = byId ? toIsoDateString(row.tgl_id) : key;
    if (isLewotobi && row.mode !== 'PD') {
      return res.status(400).json({ status: 'error', error: 'Hanya terbitan Cuaca Buruk (PD) yang dikirim ke sosmed.' });
    }
    if (isLewotobi && row.status_sosmed === undefined) {
      return res.status(409).json({ status: 'error', error: 'Kirim sosmed Lewotobi belum siap. Minta admin menjalankan migration 038 (npm run db:migrate).' });
    }
    if (row.status_qc !== 'QC PASS') {
      return res.status(400).json({ status: 'error', error: 'Produk belum QC PASS.' });
    }
    if (row.status_sosmed === 'Sending' && dispatchTracker.isActive(type, key)) {
      return res.status(409).json({ status: 'error', error: 'Produk sedang dikirim. Tunggu hingga selesai.' });
    }

    const { productSettings } = getProductsConfig();
    if (productSettings?.[type]?.sosmedEnabled === false) {
      return res.status(400).json({ status: 'error', error: 'Kirim sosmed dinonaktifkan untuk produk ini (Admin → Produk Dashboard).' });
    }
    const webhookUrl = await resolveSosmedWebhook(type, productSettings);
    if (!webhookUrl) {
      return res.status(400).json({ status: 'error', error: 'Webhook sosmed belum diatur (Admin → Produk Dashboard → Webhook & Sosmed).' });
    }
    const storageStatus = getPublicStorageStatus();
    if (!storageStatus.mode) {
      return res.status(400).json({ status: 'error', error: storageStatus.reason });
    }

    // Grup infografis yang dikirim (kosong = grup bawaan); divalidasi sebelum status diubah.
    const chosen = await resolveRenderGroup(type, groupId);
    if (!chosen.slides.length) {
      return res.status(400).json({ status: 'error', error: 'Tidak ada slide infografis aktif untuk dikirim.' });
    }
    const chosenGroupId = chosen.group ? chosen.group.id : undefined;

    const { caption, source, aiError } = await buildSosmedCaption(type, row, productSettings);
    await pool.query(`UPDATE ${table} SET status_sosmed = 'Sending' WHERE ${keyCol} = $1`, [key]);
    await auditLog(req, 'sosmed.publish', { tglId, type, ...(byId ? { id: row.id } : {}), caption_source: source, group: chosen.group ? chosen.group.name : null, theme });
    await recordActivity(req, {
      type, key, activity: 'sosmed',
      description: `Kirim ke sosmed dimulai (caption ${source === 'ai' ? 'AI' : 'manual'})`,
      details: { to: 'Sending', caption_source: source },
    });
    const logSosmedResult = (status) => recordActivity(null, {
      type, key, activity: 'sosmed', actorName: 'Sistem (n8n)',
      description: `Status sosmed: ${status}`, details: { to: status },
    });

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const sendId = dispatchTracker.createSendId(type, key);
    const callbackUrl = resolveCallbackUrl();
    dispatchTracker.start(type, key, { sendId, waitMs: RENDER_BUDGET_MS + N8N_RESPONSE_TIMEOUT_MS });
    // Hanya ubah status bila pengiriman ini masih yang terakhir (kirim ulang tidak ditimpa proses lama).
    const isCurrent = () => dispatchTracker.current(type, key)?.sendId === sendId;
    const setStatus = (status) => (isCurrent()
      ? pool.query(`UPDATE ${table} SET status_sosmed = $1 WHERE ${keyCol} = $2`, [status, key])
        .then(() => logSosmedResult(status))
      : Promise.resolve());
    let waitingCallback = false;
    (async () => {
      let published;
      try {
        published = await publishArchiveInfographics({ type, tglId, recordId: byId ? row.id : undefined, baseUrl, groupId: chosenGroupId, theme });
        if (!published.images.length) throw new Error('Tidak ada slide infografis aktif untuk dikirim');
      } catch (err) {
        console.error(`[SOSMED] publish ${type} ${key}: render/unggah gagal:`, err.message);
        return setStatus('ERROR');
      }
      const payload = {
        produk: type,
        produk_label: PRODUCT_LABELS[type] || type,
        tanggal: tglId,
        links: published.images.map((img) => img.url),
        caption,
        caption_source: source,
        send_id: sendId,
        callback_url: callbackUrl,
        callback_token: callbackUrl ? dispatchTracker.signSendId(sendId) : null,
      };
      const finalStatus = await sendToN8n(webhookUrl, payload);
      const cur = dispatchTracker.current(type, key);
      if (!cur || cur.sendId !== sendId || cur.done) {
        // Callback sudah masuk lebih dulu (atau ada kirim ulang) → jangan timpa.
        console.log(`[SOSMED] publish ${type} ${key}: response n8n diabaikan (status sudah dari callback / kirim ulang)`);
        return;
      }
      if (finalStatus.pending && callbackUrl) {
        waitingCallback = true;
        dispatchTracker.extend(type, key, sendId, CALLBACK_WAIT_MS);
        console.log(`[SOSMED] publish ${type} ${key}: menunggu callback n8n maks. ${CALLBACK_WAIT_MS / 60000} menit (${finalStatus.detail})`);
        setTimeout(() => {
          const cur = dispatchTracker.current(type, key);
          if (!cur || cur.sendId !== sendId || cur.done) return;
          dispatchTracker.finish(type, key, sendId);
          pool.query(`UPDATE ${table} SET status_sosmed = 'Belum Dikonfirmasi' WHERE ${keyCol} = $1 AND status_sosmed = 'Sending'`, [key])
            .then(() => {
              console.log(`[SOSMED] publish ${type} ${key}: callback tidak datang → Belum Dikonfirmasi`);
              return logSosmedResult('Belum Dikonfirmasi');
            })
            .catch((err) => console.error('[SOSMED] gagal set Belum Dikonfirmasi:', err.message));
        }, CALLBACK_WAIT_MS).unref();
        return;
      }
      console.log(`[SOSMED] publish ${type} ${key}: ${payload.links.length} link → ${finalStatus.status}${finalStatus.detail ? ` (${finalStatus.detail})` : ''}`);
      await setStatus(finalStatus.status);
    })()
      .catch((err) => {
        console.error(`[SOSMED] publish ${type} ${key} gagal:`, err.message);
        return setStatus('ERROR').then(() => publishProduct(null, { type, key, activity: 'sosmed' })).catch(() => {});
      })
      .finally(() => { if (!waitingCallback) dispatchTracker.finish(type, key, sendId); });

    return res.json({
      status: 'success',
      message: 'Infografis sedang diunggah dan dikirim ke sosmed di latar belakang.',
      caption,
      captionSource: source,
      aiError: aiError || null,
    });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memulai kirim sosmed');
  }
});

// POST /api/sosmed/publish-callback — dipanggil n8n di akhir workflow (server-ke-server, tanpa login/CSRF).
// Body: { send_id, token, status: 'Terkirim' | 'ERROR', pesan? }. Token = callback_token dari payload publish
// (boleh juga header x-callback-token). Callback dari pengiriman lama (sudah ada kirim ulang) diabaikan (409).
router.post('/publish-callback', async (req, res) => {
  try {
    const body = req.body || {};
    const sendId = body.send_id || body.sendId;
    const token = req.get('x-callback-token') || body.token || body.callback_token;
    const check = dispatchTracker.verifyCallback(sendId, token);
    if (check.error) return res.status(401).json({ status: 'error', error: check.error });

    const status = mapN8nStatus(body.status);
    if (!status) return res.status(400).json({ status: 'error', error: "Field status wajib 'Terkirim' atau 'ERROR'." });

    const cur = dispatchTracker.current(check.type, check.tglId);
    if (cur && cur.sendId && cur.sendId !== sendId) {
      return res.status(409).json({ status: 'error', error: 'Callback dari pengiriman lama diabaikan (sudah ada kirim ulang).' });
    }

    const table = getTableForType(check.type);
    const result = await pool.query(
      `UPDATE ${table} SET status_sosmed = $1 WHERE ${keyColumn(check.type)} = $2 RETURNING to_char(tgl_id, 'YYYY-MM-DD') AS tgl`,
      [status, check.tglId]
    );
    if (!result.rowCount) return res.status(404).json({ status: 'error', error: 'Data produk tidak ditemukan.' });
    dispatchTracker.finish(check.type, check.tglId, sendId);
    const pesan = body.pesan || body.message ? String(body.pesan || body.message).slice(0, 300) : null;
    await auditLog(req, 'sosmed.callback', { type: check.type, tglId: check.tglId, status, pesan, sendId });
    await recordActivity(null, {
      type: check.type, key: check.tglId, activity: 'sosmed', actorName: 'Sistem (n8n)',
      description: `Status sosmed: ${status}${pesan ? ` — ${pesan}` : ''}`, details: { to: status, pesan },
    });
    console.log(`[SOSMED] callback ${check.type} ${check.tglId}: ${status}${pesan ? ` (${pesan})` : ''}`);
    res.json({ status: 'success', produk: check.type, tanggal: result.rows[0].tgl, status_sosmed: status });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memproses callback sosmed');
  }
});

// GET /api/sosmed/caption-keys — daftar key {{...}} per produk untuk editor caption admin.
router.get('/caption-keys', requireAuth, requireRole('admin'), (req, res) => {
  res.json({ status: 'success', keys: CAPTION_KEYS, defaults: DEFAULT_CAPTIONS, waDefaults: DEFAULT_WA_CAPTION });
});

// POST /api/sosmed/caption-preview — isi template dengan data terbaru produk (atau data contoh). Tanpa AI.
router.post('/caption-preview', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { type, template } = req.body || {};
    if (!SOSMED_PUBLISH_TYPES.has(type)) return res.status(400).json({ status: 'error', error: 'Produk tidak dikenal.' });
    const table = getTableForType(type);
    const { rows } = await pool.query(type === 'lewotobi'
      ? `SELECT * FROM ${table} WHERE mode = 'PD' ORDER BY tgl_id DESC, jam_mulai DESC, id DESC LIMIT 1`
      : `SELECT * FROM ${table} ORDER BY tgl_id DESC, id DESC LIMIT 1`);
    let row = rows[0];
    let source = 'latest';
    if (!row) {
      const form = INFOGRAPHIC_FORMS.find((f) => f.id === type);
      row = form?.sampleData?.data || form?.sampleData || {};
      source = 'sample';
    }
    const vars = buildCaptionVars(type, row);
    const d = row.tgl_id instanceof Date ? row.tgl_id : null;
    const tglId = d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : (row.tgl_id || null);
    res.json({ status: 'success', text: fillCaption(String(template || ''), vars), source, tglId });
  } catch (err) {
    handleRouteError(res, err, 'Gagal membuat preview caption');
  }
});

// POST /api/sosmed/send
router.post('/send', requireAuth, async (req, res) => {
  try {
    const { tglId, type = 'harian' } = req.body;
    requireDate(tglId);
    const table = getTableForType(type);

    const { rows } = await pool.query(`SELECT * FROM ${table} WHERE tgl_id = $1`, [tglId]);
    if (rows.length === 0) return res.json({ status: 'error', message: 'ID Tanggal tidak ditemukan.' });

    const data = rows[0];

    // Fetch dynamic webhook from admin settings with fallback to environment variable
    const whRows = await pool.query("SELECT url FROM webhooks WHERE name ILIKE '%n8n%' AND name NOT ILIKE '%gts%' AND name NOT ILIKE '%observer%' AND status = 'active' LIMIT 1");
    const N8N_URL = whRows.rows.length > 0 ? whRows.rows[0].url : N8N_WEBHOOK_URL;

    if (!N8N_URL) {
      return res.json({ status: 'error', message: 'Webhook N8N aktif tidak ditemukan di pengaturan Admin maupun .env' });
    }

    // Check for existing session (persistence)
    if (type === 'harian' && data.status_sosmed === 'On Process' && data.resume_url && data.previews_json) {
      return res.json({
        status: 'success',
        previews: JSON.parse(data.previews_json),
        resumeUrl: data.resume_url,
        message: 'Memulihkan sesi QC sebelumnya...'
      });
    }

    // Infografis EJS: bila produk punya slide aktif, PNG-nya diunggah ke penyimpanan publik (R2 / uploads)
    // dan URL-nya dikirim ke n8n sebagai infographic_images. Tolak lebih awal bila penyimpanan belum siap.
    const activeSlides = await pool.query(
      'SELECT COUNT(*)::int AS n FROM infographic_templates WHERE form_id = $1 AND is_active = TRUE',
      [type]
    );
    const hasInfographics = activeSlides.rows[0].n > 0;
    if (hasInfographics) {
      const storageStatus = getPublicStorageStatus();
      if (!storageStatus.mode) {
        return res.json({ status: 'error', message: storageStatus.reason });
      }
    }

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const makeAbsolute = (path) => {
      if (!path) return null;
      if (typeof path !== 'string') return path;
      if (path.startsWith('http')) return path;
      return `${baseUrl}${path}`;
    };

    const rawImages = data.previews_json ? (typeof data.previews_json === 'string' ? JSON.parse(data.previews_json) : data.previews_json) : [];

    let payload = {
      type: type === 'bandara' ? 'cuaca_bandara' : type,
      tglId,
      pdf_url: makeAbsolute(data.pdf_file_path),
      converted_images: Array.isArray(rawImages) ? rawImages.map(img => makeAbsolute(img)) : [],
      // Diisi di background (render Puppeteer + upload): [{ order, slide_id, slide_name, url }]
      infographic_images: [],
      infographic_storage: null,
    };

    if (type === 'harian') {
      // Date calculations
      const d1 = new Date(tglId);
      const d2 = new Date(d1); d2.setDate(d1.getDate() + 1);
      const d3 = new Date(d1); d3.setDate(d1.getDate() + 2);

      const formatIndoDate = (dateStr) => {
        const mo = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
        const p = dateStr.split('-');
        return p[2] + ' ' + mo[parseInt(p[1]) - 1] + ' ' + p[0];
      };

      const assetResult = await pool.query('SELECT * FROM assets LIMIT 1');
      const assetData = assetResult.rows[0] || {};

      const periodeLabel = formatIndoRange(d1, d3);
      const h1Label = formatIndoDate(tglId);
      const h2Label = formatIndoDate(d2.toISOString().split('T')[0]);
      const h3Label = formatIndoDate(d3.toISOString().split('T')[0]);

      let narasiCaption = `PERINGATAN DINI CUACA HARIAN\nBerlaku mulai: ${periodeLabel}\n\n`;

      narasiCaption += `DINAMIKA ATMOSFER:\n`;
      const dinamikaHtml = data.dinamika_atmosfer || '';
      if (dinamikaHtml) {
         const dinamikaPts = dinamikaHtml.split('|||').filter(Boolean).map(p => `- ${p.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>?/gm, '').trim()}`);
         narasiCaption += dinamikaPts.join('\n') + '\n\n';
      } else {
         narasiCaption += `- Tidak ada data.\n\n`;
      }

      narasiCaption += `POTENSI CUACA EKSTREM:\n`;
      const days = [
        { label: `Hari 1 (${h1Label})`, cols: { Waspada: data.day1_waspada, Siaga: data.day1_siaga, Awas: data.day1_awas, 'Angin Kencang': data.day1_angin } },
        { label: `Hari 2 (${h2Label})`, cols: { Waspada: data.day2_waspada, Siaga: data.day2_siaga, Awas: data.day2_awas, 'Angin Kencang': data.day2_angin } },
        { label: `Hari 3 (${h3Label})`, cols: { Waspada: data.day3_waspada, Siaga: data.day3_siaga, Awas: data.day3_awas, 'Angin Kencang': data.day3_angin } },
      ];

      days.forEach(d => {
        narasiCaption += `\n${d.label}:\n`;
        let hasPotensi = false;
        Object.entries(d.cols).forEach(([cat, val]) => {
          if (val && val !== '-' && val.trim() !== '') {
            narasiCaption += `- ${cat}: ${val}\n`;
            hasPotensi = true;
          }
        });
        if (!hasPotensi) narasiCaption += `- Tidak ada potensi\n`;
      });

      narasiCaption += `\nHIMBAUAN:\n`;
      const himbauanHtml = data.himbauan || '';
      if (himbauanHtml) {
         const himbauanPts = himbauanHtml.split('|||').filter(Boolean).map(p => `- ${p.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>?/gm, '').trim()}`);
         narasiCaption += himbauanPts.join('\n');
      } else {
         narasiCaption += `- Nil`;
      }

      payload = {
        ...payload,
        callback_url: `${baseUrl}/api/sosmed/callback`,
        finalize_url: `${baseUrl}/api/sosmed/finalize`,
        webhook_key: process.env.N8N_SECRET_KEY,
        periode: periodeLabel,
        hari_1_label: h1Label,
        hari_2_label: h2Label,
        hari_3_label: h3Label,
        forecaster: data.forecaster,
        nip: data.nip || '-',
        assets: {
          angin_3000ft: assetData.angin_3000ft || "MAHEDgyNgyA",
          angin_3000ft_h1: assetData.angin_3000ft_h1 || "MAHEDgyNgyA",
          mjo: assetData.mjo || "MAHEDgyNgyA",
          olr: assetData.olr || "MAHEDgyNgyA",
          sst_analysis: assetData.sst_analysis || "MAHEDgyNgyA",
          tekanan_udara: assetData.tekanan_udara || "MAHEDgyNgyA"
        },
        dinamika: (data.dinamika_atmosfer || '').replace(/\|\|\|/g, '\n• ').replace(/^[•\-\*\s]+/gm, '• '),
        himbauan: (data.himbauan || '').replace(/\|\|\|/g, '\n• ').replace(/^[•\-\*\s]+/gm, '• '),
        tabel: {
          hari_1: { waspada: data.day1_waspada, siaga: data.day1_siaga, awas: data.day1_awas, angin: data.day1_angin },
          hari_2: { waspada: data.day2_waspada, siaga: data.day2_siaga, awas: data.day2_awas, angin: data.day2_angin },
          hari_3: { waspada: data.day3_waspada, siaga: data.day3_siaga, awas: data.day3_awas, angin: data.day3_angin }
        },
        Narasi_Caption: narasiCaption
      };
    } else if (type === 'mingguan') {
      // Mingguan
      let nip = '-';
      if (data.forecaster) {
        const fc = await pool.query('SELECT nip FROM forecasters WHERE name = $1', [data.forecaster]);
        if (fc.rows.length) nip = fc.rows[0].nip;
      }

      let rawJson = {};
      if (data.raw_json) {
        rawJson = typeof data.raw_json === 'string' ? JSON.parse(data.raw_json) : data.raw_json;
      }

      let pantauanFormatted = '';
      if (rawJson.pantauanData) {
        pantauanFormatted = formatPantauanMingguan(rawJson.pantauanData);
      } else {
        // Fallback to data.pantauan (could be array or string)
        const rawPantauan = data.pantauan || '';
        if (Array.isArray(rawPantauan)) {
          pantauanFormatted = rawPantauan.join('\n• ');
        } else if (typeof rawPantauan === 'string') {
          if (rawPantauan.startsWith('{')) {
            pantauanFormatted = rawPantauan.replace(/^\{|\}$/g, '').split('","').map(s => s.replace(/^"|"$/g, '').trim()).join('\n• ');
          } else {
            pantauanFormatted = rawPantauan.replace(/\|\|\|/g, '\n• ');
          }
        }
      }

      payload = {
        ...payload,
        ...rawJson,
        callback_url: `${baseUrl}/api/sosmed/callback`,
        finalize_url: `${baseUrl}/api/sosmed/finalize`,
        webhook_key: process.env.N8N_SECRET_KEY,
        forecaster: data.forecaster,
        nip,
        peringatan: (data.peringatan || '').replace(/\|\|\|/g, '\n• '),
        pantauan: pantauanFormatted.startsWith('• ') ? pantauanFormatted : '• ' + pantauanFormatted
      }
    } else if (type === 'bandara') {
      // Bandara
      let nip = '-';
      if (data.forecaster) {
        const fc = await pool.query('SELECT nip FROM forecasters WHERE name = $1', [data.forecaster]);
        if (fc.rows.length) nip = fc.rows[0].nip;
      }

      let rawJson = {};
      if (data.raw_json) {
        rawJson = typeof data.raw_json === 'string' ? JSON.parse(data.raw_json) : data.raw_json;
      }

      payload = {
        ...payload,
        callback_url: `${baseUrl}/api/sosmed/callback`,
        finalize_url: `${baseUrl}/api/sosmed/finalize`,
        webhook_key: process.env.N8N_SECRET_KEY,
        forecaster: data.forecaster,
        nip,
        peringatan: (data.peringatan || '').replace(/\|\|\|/g, '\n• '),
        rawJson
      }
    }

    // Set status to On Process
    await pool.query(`UPDATE ${getTableForType(type)} SET status_sosmed = 'On Process' WHERE tgl_id = $1`, [tglId]);

    // Send to n8n in background to avoid Cloudflare 524 timeouts
    console.log(`[SOSMED] Triggering n8n in background: ${N8N_URL}`);

    (async () => {
      if (hasInfographics) {
        const published = await publishArchiveInfographics({ type, tglId, baseUrl });
        payload.infographic_images = published.images;
        payload.infographic_storage = published.storage;
        console.log(`[SOSMED] ${published.images.length} infografis diunggah (${published.storage}) untuk ${type} ${tglId}`);
      }
      return axios.post(N8N_URL, payload, {
        headers: { 'Content-Type': 'application/json' },
        timeout: 300000 // 5 minutes inner timeout
      });
    })().then(async (response) => {
      const resJson = response.data;
      console.log(`[SOSMED] n8n background response for /send:`, resJson);
      if (resJson.previews && resJson.resumeUrl) {
        await pool.query(
          `UPDATE ${table} SET status_sosmed = 'Ready for QC', resume_url = $1, previews_json = $2 WHERE tgl_id = $3`,
          [resJson.resumeUrl, JSON.stringify(resJson.previews), tglId]
        ).catch(e => console.error('[SOSMED] Error updating DB after background n8n:', e));
      }
    }).catch(async (err) => {
      console.error('[SOSMED] n8n background process failed:', err.message);
      try {
        await pool.query(
          `UPDATE ${table} SET status_sosmed = 'ERROR' WHERE tgl_id = $1 AND status_sosmed = 'On Process'`, 
          [tglId]
        );
      } catch (e) {}
    });

    await auditLog(req, 'sosmed.send', { tglId, type });
    return res.json({
      status: 'success',
      message: 'Proses background dimulai. Mohon tunggu...',
      isAsync: true
    });
  } catch (err) {
    if (req.body.tglId) {
      try {
        const errTable = getTableForType(req.body.type);
        await pool.query(`UPDATE ${errTable} SET status_sosmed = 'ERROR' WHERE tgl_id = $1`, [req.body.tglId]);
      } catch (_) { }
    }
    console.error('Error triggering n8n:', err);
    handleRouteError(res, err, 'Gagal memulai proses sosmed');
  }
});

// POST /api/sosmed/status - replaces GAS updateStatusToSending(tglId)
router.post('/status', requireAuth, async (req, res) => {
  try {
    const { tglId, status, type = 'harian' } = req.body;
    requireDate(tglId);
    const nextStatus = normalizeStatus(status, STATUS_SOSMED, 'Sending', 'status');
    const table = getTableForType(type);

    await pool.query(
      `UPDATE ${table} SET status_sosmed = $1 WHERE tgl_id = $2`,
      [nextStatus, tglId]
    );
    await auditLog(req, 'sosmed.status', { tglId, type, status: nextStatus });
    res.json({ status: 'success', message: 'Status updated to ' + nextStatus });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /api/sosmed/config/:type
router.get('/config/:type', async (req, res) => {
  try {
    const { type } = req.params;
    const { rows } = await pool.query('SELECT * FROM sosmed_configs WHERE type = $1', [type]);
    if (rows.length === 0) return res.status(404).json({ error: 'Config not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/sosmed/config/:type
router.post('/config/:type', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { type } = req.params;
    const { mandatory_indices, default_indices } = req.body;

    await pool.query(
      `INSERT INTO sosmed_configs (type, mandatory_indices, default_indices, updated_at)
       VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
       ON CONFLICT (type) DO UPDATE SET 
         mandatory_indices = EXCLUDED.mandatory_indices,
         default_indices = EXCLUDED.default_indices,
         updated_at = CURRENT_TIMESTAMP`,
      [type, mandatory_indices, default_indices]
    );

    await auditLog(req, 'sosmed.config.update', { type });
    res.json({ status: 'success', message: 'Config updated' });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// POST /api/sosmed/resume - Proxies the selection back to n8n
router.post('/resume', requireAuth, async (req, res) => {
  try {
    const { resumeUrl, selectedIndices, selectedUrls, tglId, type } = req.body;
    if (!resumeUrl) return res.status(400).json({ error: 'Missing resumeUrl' });
    requireDate(tglId);

    // Update status to 'Sending' so polling understands we've resumed
    const table = getTableForType(type);
    await pool.query(`UPDATE ${table} SET status_sosmed = 'Sending' WHERE tgl_id = $1`, [tglId]);

    console.log(`[SOSMED] Resuming n8n in background: ${resumeUrl}`);

    const baseUrl = `${req.protocol}://${req.get('host')}`;

    // Call n8n in background
    axios.post(resumeUrl, {
      tglId,
      type,
      selectedIndices,
      selectedUrls,
      finalize_url: `${baseUrl}/api/sosmed/finalize`,
      webhook_key: process.env.N8N_SECRET_KEY,
      finalizedAt: new Date().toISOString()
    }, {
      timeout: 300000 // 5 minutes
    }).then(async (response) => {
      const resData = response.data;
      console.log(`[SOSMED] n8n background response for /resume (${response.status}):`, typeof resData === 'object' ? JSON.stringify(resData) : String(resData));

      // Flexible check for "Terkirim" (handles string, object, and arrays)
      const resItem = Array.isArray(resData) ? resData[0] : resData;
      const isSuccess = 
        resData === 'Terkirim' || 
        (resItem && resItem.status === 'Terkirim') ||
        (resItem && resItem.data === 'Terkirim') ||
        (typeof resData === 'string' && resData.includes('Terkirim'));

      if (isSuccess) {
        console.log(`[SOSMED] Finalizing via synchronous response for ${tglId}`);
        await pool.query(
          `UPDATE ${table} SET status_sosmed = 'Terkirim' WHERE tgl_id = $1`,
          [tglId]
        );
      } else {
        console.warn(`[SOSMED] n8n responded but no 'Terkirim' status found for ${tglId}. Body:`, resData);
      }
    }).catch(err => {
      console.error(`[SOSMED] Background resume n8n error for ${tglId}:`, err.message);
    });

    await auditLog(req, 'sosmed.resume', { tglId, type, selectedIndices });
    res.json({ status: 'success', message: 'Resume signal sent. Processing...' });
  } catch (err) {
    console.error('Error starting resume process:', err);
    res.status(500).json({
      status: 'error',
      message: err.message
    });
  }
});

// POST /api/sosmed/callback - n8n calls this when background processing is done
router.post('/callback', requireWebhookSecret, async (req, res) => {
  try {
    const { tglId, type, previews, resumeUrl } = req.body;
    requireDate(tglId);
    const table = getTableForType(type);

    await pool.query(
      `UPDATE ${table} SET 
        status_sosmed = 'Ready for QC', 
        previews_json = $1, 
        resume_url = $2 
       WHERE tgl_id = $3`,
      [JSON.stringify(previews || []), resumeUrl, tglId]
    );

    res.json({ status: 'success', message: 'Data updated' });
  } catch (err) {
    console.error('Error in sosmed callback:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/sosmed/finalize - n8n calls this when final distribution is done
router.post('/finalize', requireWebhookSecret, async (req, res) => {
  try {
    const { tglId, status, type = 'harian' } = req.body;
    requireDate(tglId);
    const nextStatus = normalizeStatus(status, STATUS_SOSMED, 'Terkirim', 'status');
    const table = getTableForType(type);

    await pool.query(
      `UPDATE ${table} SET status_sosmed = $1 WHERE tgl_id = $2`,
      [nextStatus, tglId]
    );

    console.log(`[SOSMED] Finalized: ${tglId} as ${nextStatus}`);
    res.json({ status: 'success', message: 'Finalized successfully' });
  } catch (err) {
    console.error('Finalize error:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/sosmed/whatsapp - Direct send to WhatsApp webhook
router.post('/whatsapp', requireAuth, async (req, res) => {
  try {
    const { tglId, type = 'harian' } = req.body;
    requireDate(tglId);
    const table = getTableForType(type);

    const { rows } = await pool.query(`SELECT * FROM ${table} WHERE tgl_id = $1`, [tglId]);
    if (rows.length === 0) return res.json({ status: 'error', message: 'ID Tanggal tidak ditemukan.' });

    const data = rows[0];

    // Find WhatsApp webhook
    const whRows = await pool.query("SELECT url FROM webhooks WHERE name ILIKE '%whatsapp%' AND name NOT ILIKE '%gts%' AND name NOT ILIKE '%observer%' AND status = 'active' LIMIT 1");
    if (whRows.rows.length === 0) {
      return res.json({ status: 'error', message: 'Webhook WhatsApp aktif tidak ditemukan. Silahkan tambahkan di Admin > Webhooks.' });
    }
    const WA_URL = whRows.rows[0].url;

    const convertedImages = data.previews_json ? (typeof data.previews_json === 'string' ? JSON.parse(data.previews_json) : data.previews_json) : [];

    if (convertedImages.length === 0) {
      return res.json({
        status: 'error',
        message: 'Gambar PDF belum siap. Silahkan klik tombol "Cetak PDF" terlebih dahulu untuk mengonversi dokumen ke gambar.'
      });
    }

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const makeAbsolute = (path) => {
      if (!path) return null;
      if (path.startsWith('http')) return path;
      return `${baseUrl}${path}`;
    };

    // Prepare Base64 data for cross-PC compatibility
    const getBase64 = (relPath) => {
      if (!relPath) return null;
      try {
        const cleanPath = relPath.startsWith('/') ? relPath.substring(1) : relPath;
        const fullPath = path.resolve(__dirname, '..', cleanPath);
        console.log(`[BASE64] Checking: ${fullPath}`);
        if (fs.existsSync(fullPath)) {
          return fs.readFileSync(fullPath).toString('base64');
        } else {
          console.warn(`[BASE64] File not found: ${fullPath}`);
          return null;
        }
      } catch (e) {
        console.error(`[BASE64] Error reading ${relPath}`, e);
        return null;
      }
    };

    const pdfBase64 = getBase64(data.pdf_file_path);
    const imagesBase64 = convertedImages.map(imgPath => ({
      filename: path.basename(imgPath),
      content: getBase64(imgPath)
    })).filter(img => img.content !== null);

    const payload = {
      type: type === 'bandara' ? 'cuaca_bandara' : type,
      tglId,
      pdf_url: makeAbsolute(data.pdf_file_path),
      pdf_base64: pdfBase64, // New!
      converted_images: convertedImages.map(img => makeAbsolute(img)),
      images_base64: imagesBase64, // New!
      forecaster: data.forecaster,
      timestamp: new Date().toISOString()
    };

    console.log(`[WHATSAPP] Sending to: ${WA_URL} (with base64 data)`);
    await axios.post(WA_URL, payload);

    await auditLog(req, 'sosmed.whatsapp', { tglId, type });
    res.json({ status: 'success', message: 'Berhasil dikirim ke WhatsApp (dengan Data Base64)!' });
  } catch (err) {
    console.error('WhatsApp send error:', err);
    res.status(500).json({ status: 'error', message: err.message });
  }
});

router.sendToN8n = sendToN8n; // diekspos untuk pengujian pemetaan balasan n8n
module.exports = router;

/**
 * Formats raw pantauan data object into narrative strings (Weekly)
 * Mimics formatPantauanForDB in MingguanPage.jsx
 */
function formatPantauanMingguan(d) {
  if (!d) return "";
  const lines = [];
  const strip = (h) => (h || '').replace(/<[^>]*>?/gm, '').trim();

  if (d.musim) lines.push(strip(d.musim));
  if (d.regional) lines.push(strip(d.regional));
  if (d.sigWeather && d.sigWeather.length > 0) {
    d.sigWeather.forEach(pt => lines.push(strip(pt)));
  }
  if (d.kelembaban) lines.push(strip(d.kelembaban));
  
  // D. Suhu Muka Laut — text mode vs parameter mode
  if (d.suhuLautMode === 'text') {
    if (d.suhuLautText) lines.push(strip(d.suhuLautText));
  } else if (d.suhuLaut) {
    lines.push(`Suhu muka laut di wilayah NTT umumnya berkisar antara ${d.suhuLaut.min}°C – ${d.suhuLaut.max}°C dengan anomali suhu muka laut di wilayah NTT berkisar antara ${d.suhuLaut.anomaliMin}°C hingga ${d.suhuLaut.anomaliMax}°C.`);
  }
  
  // E. Tekanan Udara — text mode vs parameter mode
  if (d.tekananMode === 'text') {
    if (d.tekananText) lines.push(strip(d.tekananText));
  } else if (d.tekanan) {
    lines.push(`Tekanan udara di wilayah Indonesia pada umumnya berkisar antara ${d.tekanan.indoMin} – ${d.tekanan.indoMax} hPa. Tekanan udara di wilayah Asia berkisar antara ${d.tekanan.asiaMin} – ${d.tekanan.asiaMax} hPa, sedangkan di wilayah Australia berkisar antara ${d.tekanan.ausMin} hPa – ${d.tekanan.ausMax} hPa.`);
  }

  // F. General Condition — text mode vs parameter mode
  if (d.generalMode === 'text') {
    if (d.generalText) lines.push(strip(d.generalText));
  } else if (d.general) {
    const genCuaca = (d.general.cuacaA && d.general.cuacaA !== '-')
      ? (d.general.cuacaB && d.general.cuacaB !== '-' ? `${d.general.cuacaA} – ${d.general.cuacaB}` : d.general.cuacaA)
      : '-';
    let genPotensi = '';
    if (d.general.potensiOn) {
      const pRange = (d.general.potensiA && d.general.potensiA !== '-')
        ? (d.general.potensiB && d.general.potensiB !== '-' ? `${d.general.potensiA} – ${d.general.potensiB}` : d.general.potensiA)
        : '';
      const ex = [];
      if (d.general.petir) ex.push('petir');
      if (d.general.angin) ex.push('angin kencang');
      const ekstra = ex.length > 0 ? ` disertai ${ex.join(' dan ')}` : '';
      const lokasi = d.general.lokasi || 'seluruh wilayah NTT';
      if (pRange) genPotensi = ` dan ada potensi ${pRange} di ${lokasi}${ekstra}`;
    }
    lines.push(`Kondisi cuaca secara umum ${genCuaca}${genPotensi}. Suhu udara berkisar dari ${d.general.suhuMin} – ${d.general.suhuMax}°C, kelembaban udara berkisar antara ${d.general.lembapMin} – ${d.general.lembapMax}%.`);
  }

  return lines.join('\n• ');
}
