const router = require('express').Router();
const pool = require('../db');
const axios = require('axios');
const path = require('path');
const fs = require('fs');
const { getTableForType } = require('../utils/tableHelper');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const auditLog = require('../utils/auditLog');
const { requireDate, normalizeStatus, STATUS_SOSMED, handleRouteError } = require('../utils/security');

const N8N_WEBHOOK_URL = process.env.N8N_WEBHOOK_URL;

function requireWebhookSecret(req, res, next) {
  const expected = process.env.N8N_SECRET_KEY;
  if (!expected) return res.status(500).json({ status: 'error', error: 'N8N_SECRET_KEY not configured' });
  const provided = req.get('x-webhook-secret') || req.body.key;
  if (provided !== expected) return res.status(401).json({ status: 'error', error: 'Unauthorized' });
  next();
}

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
    const whRows = await pool.query("SELECT url FROM webhooks WHERE name ILIKE '%n8n%' AND status = 'active' LIMIT 1");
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
      converted_images: Array.isArray(rawImages) ? rawImages.map(img => makeAbsolute(img)) : []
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

      const periodeLabel = `${d1.getDate()} - ${d3.getDate()} ${["JANUARI", "FEBRUARI", "MARET", "APRIL", "MEI", "JUNI", "JULI", "AGUSTUS", "SEPTEMBER", "OKTOBER", "NOVEMBER", "DESEMBER"][d1.getMonth()]} ${d1.getFullYear()}`;
      const h1Label = formatIndoDate(tglId);
      const h2Label = formatIndoDate(d2.toISOString().split('T')[0]);
      const h3Label = formatIndoDate(d3.toISOString().split('T')[0]);

      let narasiCaption = `PERINGATAN DINI CUACA HARIAN\nBerlaku mulai: ${periodeLabel}\n\n`;

      narasiCaption += `DINAMIKA ATMOSFER:\n`;
      const dinamikaHtml = data.dinamika_atmosfer || '';
      if (dinamikaHtml) {
         const dinamikaPts = dinamikaHtml.split('|||').filter(Boolean).map(p => `- ${p.replace(/<[^>]*>?/gm, '').trim()}`);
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
         const himbauanPts = himbauanHtml.split('|||').filter(Boolean).map(p => `- ${p.replace(/<[^>]*>?/gm, '').trim()}`);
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

    axios.post(N8N_URL, payload, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 300000 // 5 minutes inner timeout
    }).then(async (response) => {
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
    const whRows = await pool.query("SELECT url FROM webhooks WHERE name ILIKE '%whatsapp%' AND status = 'active' LIMIT 1");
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
