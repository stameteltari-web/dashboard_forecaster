const router = require('express').Router();
const pool = require('../db');
const axios = require('axios');
const path = require('path');
const fs = require('fs');

const N8N_WEBHOOK_URL = process.env.N8N_WEBHOOK_URL;

// POST /api/sosmed/send
router.post('/send', async (req, res) => {
  try {
    const { tglId, type = 'harian' } = req.body;
    const table = type === 'mingguan' ? 'database_prospek' : 'database_harian';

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
      type, 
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
         const mo = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
         const p = dateStr.split('-');
         return p[2] + ' ' + mo[parseInt(p[1]) - 1] + ' ' + p[0];
       };

       const assetResult = await pool.query('SELECT * FROM assets LIMIT 1');
       const assetData = assetResult.rows[0] || {};

       payload = {
         ...payload,
         periode: `${d1.getDate()} - ${d3.getDate()} ${["JANUARI","FEBRUARI","MARET","APRIL","MEI","JUNI","JULI","AGUSTUS","SEPTEMBER","OKTOBER","NOVEMBER","DESEMBER"][d1.getMonth()]} ${d1.getFullYear()}`,
         hari_1_label: formatIndoDate(tglId),
         hari_2_label: formatIndoDate(d2.toISOString().split('T')[0]),
         hari_3_label: formatIndoDate(d3.toISOString().split('T')[0]),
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
         dinamika: (data.dinamika_atmosfer || '').replace(/^[•\-\*\s]+/gm, ''),
         himbauan: (data.himbauan || '').replace(/^[•\-\*\s]+/gm, ''),
         tabel: {
           hari_1: { waspada: data.day1_waspada, siaga: data.day1_siaga, awas: data.day1_awas, angin: data.day1_angin },
           hari_2: { waspada: data.day2_waspada, siaga: data.day2_siaga, awas: data.day2_awas, angin: data.day2_angin },
           hari_3: { waspada: data.day3_waspada, siaga: data.day3_siaga, awas: data.day3_awas, angin: data.day3_angin }
         }
       };
    } else {
       // Mingguan
       let nip = '-';
       if (data.forecaster) {
          const fc = await pool.query('SELECT nip FROM forecasters WHERE name = $1', [data.forecaster]);
          if(fc.rows.length) nip = fc.rows[0].nip;
       }
       
       let rawJson = {};
       if(data.raw_json) {
         rawJson = typeof data.raw_json === 'string' ? JSON.parse(data.raw_json) : data.raw_json;
       }

       payload = {
         ...payload,
         forecaster: data.forecaster,
         nip,
         peringatan: data.peringatan,
         pantauan: data.pantauan,
         rawJson
       }
    }

     // Set status to On Process
     await pool.query(`UPDATE ${table} SET status_sosmed = 'On Process' WHERE tgl_id = $1`, [tglId]);
 
     // Send to n8n and AWAIT response
     console.log(`[SOSMED] Sending to n8n (Awaiting Response): ${N8N_URL}`);
     
     try {
       const response = await axios.post(N8N_URL, payload, {
         headers: { 'Content-Type': 'application/json' },
         timeout: 300000 // 5 minutes timeout
       });

       const resJson = response.data;

       // Save session data & set to Ready for QC
       if (resJson.previews && resJson.resumeUrl) {
          await pool.query(
            `UPDATE ${table} SET status_sosmed = 'Ready for QC', resume_url = $1, previews_json = $2 WHERE tgl_id = $3`,
            [resJson.resumeUrl, JSON.stringify(resJson.previews), tglId]
          );
       }

       return res.json({
         status: 'success',
         previews: resJson.previews || [],
         resumeUrl: resJson.resumeUrl || null,
         message: 'Proses Selesai.'
       });
     } catch (err) {
        console.error('N8N process failed:', err.message);
        await pool.query(`UPDATE ${table} SET status_sosmed = 'ERROR' WHERE tgl_id = $1`, [tglId]).catch(() => {});
        return res.json({ status: 'error', message: 'N8N Error: ' + err.message });
     }
   } catch (err) {
    // Mark as error
    if (req.body.tglId) {
       const table = req.body.type === 'mingguan' ? 'database_prospek' : 'database_harian';
       await pool.query(`UPDATE ${table} SET status_sosmed = 'ERROR' WHERE tgl_id = $1`, [req.body.tglId]).catch(() => {});
    }
    console.error('Error sending to n8n:', err);
    res.json({
      status: 'error',
      code: 'N8N_ERROR',
      message: err.message || err.toString()
    });
  }
});

// POST /api/sosmed/status - replaces GAS updateStatusToSending(tglId)
router.post('/status', async (req, res) => {
  try {
    const { tglId, status, type = 'harian' } = req.body;
    const table = type === 'mingguan' ? 'database_prospek' : 'database_harian';
    
    await pool.query(
      `UPDATE ${table} SET status_sosmed = $1 WHERE tgl_id = $2`,
      [status || 'Sending', tglId]
    );
    res.json({ message: 'Status updated to ' + (status || 'Sending') });
  } catch (err) {
    res.status(500).json({ error: err.message });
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
router.post('/config/:type', async (req, res) => {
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
    
    res.json({ status: 'success', message: 'Config updated' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/sosmed/resume - Proxies the selection back to n8n
router.post('/resume', async (req, res) => {
  try {
    const { resumeUrl, selectedIndices, selectedUrls, tglId, type } = req.body;
    if (!resumeUrl) return res.status(400).json({ error: 'Missing resumeUrl' });

    console.log(`[SOSMED] Resuming n8n via: ${resumeUrl}`);
    
    const response = await axios.post(resumeUrl, {
      tglId,
      type,
      selectedIndices,
      selectedUrls,
      finalizedAt: new Date().toISOString()
    });

    res.json({ status: 'success', data: response.data });
  } catch (err) {
    console.error('Error resuming n8n:', err);
    res.status(500).json({ 
      status: 'error', 
      message: err.response?.data?.message || err.message 
    });
  }
});

// POST /api/sosmed/callback - n8n calls this when background processing is done
router.post('/callback', async (req, res) => {
  try {
    const { tglId, type, previews, resumeUrl } = req.body;
    const table = type === 'mingguan' ? 'database_prospek' : 'database_harian';
    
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

// POST /api/sosmed/whatsapp - Direct send to WhatsApp webhook
router.post('/whatsapp', async (req, res) => {
  try {
    const { tglId, type = 'harian' } = req.body;
    const table = type === 'mingguan' ? 'database_prospek' : 'database_harian';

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
      type,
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

    res.json({ status: 'success', message: 'Berhasil dikirim ke WhatsApp (dengan Data Base64)!' });
  } catch (err) {
    console.error('WhatsApp send error:', err);
    res.status(500).json({ status: 'error', message: err.message });
  }
});

module.exports = router;
