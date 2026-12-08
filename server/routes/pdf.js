const router = require('express').Router();
const pool = require('../db');
const path = require('path');
const fs = require('fs');
const axios = require('axios');
const { execFile } = require('child_process');
const requireAuth = require('../middleware/requireAuth');
const auditLog = require('../utils/auditLog');
const { requireDate } = require('../utils/security');

async function lookupForecasterInfo(name) {
  if (!name || name === '-') return { nip: '', ttd_path: '' };
  const userRes = await pool.query(
    `SELECT nip, ttd_path FROM admin_users
     WHERE UPPER(TRIM(COALESCE(display_name, username))) = UPPER(TRIM($1))
        OR UPPER(TRIM(username)) = UPPER(TRIM($1))
     LIMIT 1`,
    [name]
  );
  if (userRes.rows.length > 0 && (userRes.rows[0].ttd_path || userRes.rows[0].nip)) {
    return {
      nip: userRes.rows[0].nip || '',
      ttd_path: userRes.rows[0].ttd_path || '',
    };
  }
  const fcRes = await pool.query(
    'SELECT nip, ttd_path FROM forecasters WHERE UPPER(TRIM(name)) = UPPER(TRIM($1)) LIMIT 1',
    [name]
  );
  if (fcRes.rows.length > 0) {
    return {
      nip: fcRes.rows[0].nip || '',
      ttd_path: fcRes.rows[0].ttd_path || '',
    };
  }
  return { nip: '', ttd_path: '' };
}

/**
 * Helper to convert PDF to PNG that works on both Windows (local dev)
 * and Linux (Docker container using system poppler-utils)
 */
async function convertPdfToPng(pdfPath, opts) {
  if (process.platform === 'linux') {
    return new Promise((resolve, reject) => {
      // Direct call to system pdftocairo (available in Docker via poppler-utils)
      const args = [
        `-${opts.format || 'png'}`,
        '-scale-to', opts.scale ? opts.scale.toString() : '1024',
        pdfPath,
        path.join(opts.out_dir, opts.out_prefix)
      ];
      console.log(`[PDF-CONV] Linux detected. Running: pdftocairo ${args.join(' ')}`);
      execFile('pdftocairo', args, (err, stdout, stderr) => {
        if (err) {
          console.error('[PDF-CONV] pdftocairo error:', stderr);
          return reject(err);
        }
        resolve(stdout);
      });
    });
  } else {
    // Fallback to pdf-poppler for Windows/Mac
    // We require it here to avoid the top-level platform check on Linux
    const pdfPoppler = require('pdf-poppler');
    return pdfPoppler.convert(pdfPath, opts);
  }
}

// POST /api/pdf/generate - uses GAS Web App for PDF generation
router.post('/generate', requireAuth, async (req, res) => {
  try {
    const { tglId } = req.body;
    if (!tglId) return res.status(400).json({ status: 'error', message: 'tglId required' });
    requireDate(tglId);

    // 1. Fetch data
    const { rows } = await pool.query(
      'SELECT * FROM database_harian WHERE DATE(tgl_id) = $1',
      [tglId]
    );
    if (rows.length === 0) return res.status(404).json({ status: 'error', message: 'Data tidak ditemukan di database_harian' });

    const data = rows[0];
    if (data.status_qc !== 'QC PASS') {
      return res.json({ status: 'error', message: 'Gagal: Belum QC PASS.' });
    }

    const pdfDir = path.join(__dirname, '..', 'uploads', 'pdfs');
    if (!fs.existsSync(pdfDir)) fs.mkdirSync(pdfDir, { recursive: true });

    const pdfFileName = `PERINGATAN_DINI_${tglId}.pdf`;
    const pdfFilePath = path.join(pdfDir, pdfFileName);

    // 2. Prepare payload
    const d1 = new Date(tglId);
    const d2 = new Date(d1); d2.setDate(d1.getDate() + 1);
    const d3 = new Date(d1); d3.setDate(d1.getDate() + 2);

    const formatIndoDate = (dateStr) => {
      const mo = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
      const p = dateStr.split('-');
      return p[2] + ' ' + mo[parseInt(p[1]) - 1] + ' ' + p[0];
    };

    const tgl1 = formatIndoDate(tglId);
    const tgl2 = formatIndoDate(d2.toISOString().split('T')[0]);
    const tgl3 = formatIndoDate(d3.toISOString().split('T')[0]);

    const stripHtml = (html) => {
      if (!html) return '';
      return html.replace(/\|\|\|/g, '\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/p>/gi, '\n')
        .replace(/<(?!\/?(b|strong)(?=>|\s))[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .trim();
    };

    const payload = {
      PERIODE: `${d1.getDate()}-${d3.getDate()} ${["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"][d1.getMonth()]} ${d1.getFullYear()}`,
      HARI_1: tgl1,
      HARI_2: tgl2,
      HARI_3: tgl3,
      WASPADA_HARI_1: data.day1_waspada || '-',
      SIAGA_HARI_1: data.day1_siaga || '-',
      AWAS_HARI_1: data.day1_awas || '-',
      ANGIN_HARI_1: data.day1_angin || '-',
      WASPADA_HARI_2: data.day2_waspada || '-',
      SIAGA_HARI_2: data.day2_siaga || '-',
      AWAS_HARI_2: data.day2_awas || '-',
      ANGIN_HARI_2: data.day2_angin || '-',
      WASPADA_HARI_3: data.day3_waspada || '-',
      SIAGA_HARI_3: data.day3_siaga || '-',
      AWAS_HARI_3: data.day3_awas || '-',
      ANGIN_HARI_3: data.day3_angin || '-',
      DINAMIKA_ATMOSFER: stripHtml(data.dinamika_atmosfer) || '-',
      HIMBAUAN: stripHtml(data.himbauan) || '-',
      TANGGAL_BUAT: tgl1,
      FORECASTER: data.forecaster || '-',
      NIP_FORECASTER: data.nip || '-',
      TTD_URL: '', // Default empty
    };

    // Fetch TTD URL from admin_users / forecasters table
    const fcInfo = await lookupForecasterInfo(data.forecaster);
    if (fcInfo.ttd_path) {
      payload.TTD_URL = fcInfo.ttd_path;
    }

    // 3. Call Google Apps Script Web App
    const gasUrl = process.env.GAS_WEBAPP_URL;
    const templateId = process.env.GAS_TEMPLATE_ID_HARIAN;

    if (!gasUrl || gasUrl.includes('FILL_ME_IN')) {
      return res.status(500).json({ status: 'error', message: 'GAS_WEBAPP_URL not configured' });
    }

    const response = await axios.post(gasUrl, {
      templateId,
      filename: pdfFileName,
      payload
    }, {
      maxRedirects: 10
    });

    if (response.data.status === 'success') {
      const pdfBuffer = Buffer.from(response.data.pdfBase64, 'base64');
      fs.writeFileSync(pdfFilePath, pdfBuffer);

      // Save to DB
      await pool.query(
        'UPDATE database_harian SET pdf_file_path = $1 WHERE DATE(tgl_id) = $2',
        ['/uploads/pdfs/' + pdfFileName, tglId]
      );
      await auditLog(req, 'pdf.generate', { type: 'harian', tglId });

      res.json({
        status: 'success',
        url: '/uploads/pdfs/' + pdfFileName,
        pdfPath: pdfFileName
      });
    } else {
      console.error('GAS Error:', response.data.message);
      res.status(500).json({ status: 'error', message: response.data.message });
    }

  } catch (err) {
    console.error('Error generating PDF via GAS:', err.message);
    res.json({ status: 'error', message: err.toString() });
  }
});

// POST /api/pdf/convert-png - locally via pdf-poppler
router.post('/convert-png', requireAuth, async (req, res) => {
  try {
    const { tglId, type = 'harian' } = req.body;
    requireDate(tglId);

    let pdfFileName = type === 'mingguan' ? `PROSPEK_MINGGUAN_${tglId}.pdf` : `PERINGATAN_DINI_${tglId}.pdf`;
    const pdfPath = path.join(__dirname, '..', 'uploads', 'pdfs', pdfFileName);

    if (!fs.existsSync(pdfPath)) {
      return res.status(404).json({ status: 'error', message: 'PDF tidak ditemukan.' });
    }

    const pngDir = path.join(__dirname, '..', 'uploads', 'pngs');
    if (!fs.existsSync(pngDir)) fs.mkdirSync(pngDir, { recursive: true });

    // Clean up old images for this specific tglId/type
    const prefix = `img_${tglId}_${type}`;
    const existingFiles = fs.readdirSync(pngDir);
    existingFiles.forEach(f => {
      if (f.startsWith(prefix)) {
        try { fs.unlinkSync(path.join(pngDir, f)); } catch(e) {}
      }
    });

    // const pdfPoppler = require('pdf-poppler'); // Moved to top
    const opts = {
      format: 'png',
      out_dir: pngDir,
      out_prefix: prefix,
      scale: 2000 // High quality
    };

    console.log(`[PDF-CONV] Converting: ${pdfFileName}`);
    await convertPdfToPng(pdfPath, opts);
    
    // Find all generated images
    const resultFiles = fs.readdirSync(pngDir)
      .filter(f => f.startsWith(prefix))
      .sort((a, b) => {
        const numA = parseInt(a.match(/-(\d+)\.png$/)?.[1] || 0);
        const numB = parseInt(b.match(/-(\d+)\.png$/)?.[1] || 0);
        return numA - numB;
      });

    const urls = resultFiles.map(f => `/uploads/pngs/${f}`);

    // Update previews so they show up in the Sosmed QC modal
    const table = type === 'mingguan' ? 'database_prospek' : 'database_harian';
    if (urls.length > 0) {
      await pool.query(
        `UPDATE ${table} SET 
          previews_json = $1 
         WHERE DATE(tgl_id) = $2`,
        [JSON.stringify(urls), tglId]
      ).catch(e => console.error('DB update error:', e));
    }

    res.json({
      status: 'success',
      urls: urls,
      url: urls[0] // Backward compatibility
    });
    await auditLog(req, 'pdf.convert_png', { type, tglId });
  } catch (err) {
    console.error('Error converting PDF to PNG:', err);
    res.json({ status: 'error', message: err.toString() });
  }
});

// POST /api/pdf/generate-mingguan - uses GAS for Mingguan
router.post('/generate-mingguan', requireAuth, async (req, res) => {
  try {
    const { tglId } = req.body;
    if (!tglId) return res.status(400).json({ status: 'error', message: 'tglId required' });
    requireDate(tglId);

    // 1. Fetch data
    const { rows } = await pool.query(
      'SELECT * FROM database_prospek WHERE DATE(tgl_id) = $1',
      [tglId]
    );
    if (rows.length === 0) return res.status(404).json({ status: 'error', message: 'Data tidak ditemukan di database_prospek' });

    const data = rows[0];
    if (data.status_qc !== 'QC PASS') {
      return res.json({ status: 'error', message: 'Gagal: Belum QC PASS.' });
    }

    const pdfDir = path.join(__dirname, '..', 'uploads', 'pdfs');
    if (!fs.existsSync(pdfDir)) fs.mkdirSync(pdfDir, { recursive: true });

    const pdfFileName = `PROSPEK_MINGGUAN_${tglId}.pdf`;
    const pdfFilePath = path.join(pdfDir, pdfFileName);

    // 2. Prepare Payload
    const d1 = new Date(tglId);
    let rawJson = {};
    if (data.raw_json) {
      rawJson = typeof data.raw_json === 'string' ? JSON.parse(data.raw_json) : data.raw_json;
    }

    let p1_str = "-";
    let p2_str = "-";
    if (rawJson.dateRanges && rawJson.dateRanges.p1) {
      p1_str = rawJson.dateRanges.p1;
      p2_str = rawJson.dateRanges.p2;
    } else {
      const d4 = new Date(d1); d4.setDate(d1.getDate() + 3);
      const d5 = new Date(d1); d5.setDate(d1.getDate() + 4);
      const d7 = new Date(d1); d7.setDate(d1.getDate() + 6);
      const mo = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
      p1_str = `${d1.getDate()}-${d4.getDate()} ${mo[d1.getMonth()]} ${d1.getFullYear()}`;
      p2_str = `${d5.getDate()}-${d7.getDate()} ${mo[d5.getMonth()]} ${d5.getFullYear()}`;
    }

    const tgl1 = `${d1.getDate()} ${["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"][d1.getMonth()]} ${d1.getFullYear()}`;

    const formatCell = (txt) => {
      if (!txt) return "-";
      return txt.replace(/\|\|\|/g, '\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<(?!\/?(b|strong)(?=>|\s))[^>]+>/g, '')
        .trim();
    };

    const fcInfo = await lookupForecasterInfo(data.forecaster);
    let nip = fcInfo.nip || '-';
    let ttdUrl = fcInfo.ttd_path || '';

    const payload = {
      PERIODE: `${p1_str.split(' ')[0]} - ${p2_str.split(' ').slice(1).join(' ')}`,
      HARI_1: tgl1,
      PERIODE1: p1_str,
      PERIODE2: p2_str,
      DINAMIKAATMOSFER: formatCell(data.pantauan),
      PERINGATANDINI: formatCell(data.peringatan),
      PTIMOR1: formatCell(data.timor_p1),
      PTIMOR2: formatCell(data.timor_p2),
      PROTE1: formatCell(data.rote_p1),
      PROTE2: formatCell(data.rote_p2),
      PSABU1: formatCell(data.sabu_p1),
      PSABU2: formatCell(data.sabu_p2),
      PSUMBA1: formatCell(data.sumba_p1),
      PSUMBA2: formatCell(data.sumba_p2),
      PFLORES1: formatCell(data.flores_p1),
      PFLORES2: formatCell(data.flores_p2),
      PADSOLE1: formatCell(data.adsole_p1),
      PADSOLE2: formatCell(data.adsole_p2),
      PALPAN1: formatCell(data.alpan_p1),
      PALPAN2: formatCell(data.alpan_p2),
      FORECASTER: data.forecaster || '-',
      NIPFORECASTER: nip,
      TTD_URL: ttdUrl
    };

    // 3. Call GAS for Mingguan
    const gasUrl = process.env.GAS_WEBAPP_URL;
    const templateId = process.env.GAS_TEMPLATE_ID_MINGGUAN;

    if (!gasUrl || gasUrl.includes('FILL_ME_IN')) {
      return res.status(500).json({ status: 'error', message: 'GAS_WEBAPP_URL not configured' });
    }

    const response = await axios.post(gasUrl, {
      templateId,
      filename: pdfFileName,
      payload
    }, {
      maxRedirects: 10
    });

    if (response.data.status === 'success') {
      const pdfBuffer = Buffer.from(response.data.pdfBase64, 'base64');
      fs.writeFileSync(pdfFilePath, pdfBuffer);

      await pool.query(
        'UPDATE database_prospek SET pdf_file_path = $1 WHERE DATE(tgl_id) = $2',
        ['/uploads/pdfs/' + pdfFileName, tglId]
      );
      await auditLog(req, 'pdf.generate', { type: 'mingguan', tglId });

      res.json({
        status: 'success',
        url: '/uploads/pdfs/' + pdfFileName,
        pdfPath: pdfFileName
      });
    } else {
      res.status(500).json({ status: 'error', message: response.data.message });
    }

  } catch (err) {
    console.error('Error generating Mingguan PDF via GAS:', err.message);
    res.json({ status: 'error', message: err.toString() });
  }
});

// ================================================================
// PUPPETEER-BASED PDF GENERATION (runs alongside GAS for comparison)
// ================================================================
const { generateHarianPDF, generateHarianPreviewImage, generateMingguanPDF, generateMingguanPreviewImage, KEPALA_STASIUN } = require('../services/pdfService');
const { addJob, getJob } = require('../services/jobQueue');

function buildHarianPuppeteerPayload(tglId, fields) {
  const d1 = new Date(tglId);
  const d2 = new Date(d1); d2.setDate(d1.getDate() + 1);
  const d3 = new Date(d1); d3.setDate(d1.getDate() + 2);

  const mo = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  const formatIndoDate = (ds) => {
    const p = ds.split('-');
    return p[2] + ' ' + mo[parseInt(p[1]) - 1] + ' ' + p[0];
  };

  const tgl1 = formatIndoDate(tglId);
  const tgl2 = formatIndoDate(d2.toISOString().split('T')[0]);
  const tgl3 = formatIndoDate(d3.toISOString().split('T')[0]);

  const stripHtml = (html) => {
    if (!html) return '';
    return html.replace(/\|\|\|/g, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<(?!\/?(?:b|strong)(?=>|\s))[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .trim();
  };

  return {
    PERIODE: `${d1.getDate()}-${d3.getDate()} ${mo[d1.getMonth()]} ${d1.getFullYear()}`,
    HARI_1: tgl1, HARI_2: tgl2, HARI_3: tgl3,
    WASPADA_HARI_1: fields.day1_waspada || '-',
    SIAGA_HARI_1: fields.day1_siaga || '-',
    AWAS_HARI_1: fields.day1_awas || '-',
    ANGIN_HARI_1: fields.day1_angin || '-',
    WASPADA_HARI_2: fields.day2_waspada || '-',
    SIAGA_HARI_2: fields.day2_siaga || '-',
    AWAS_HARI_2: fields.day2_awas || '-',
    ANGIN_HARI_2: fields.day2_angin || '-',
    WASPADA_HARI_3: fields.day3_waspada || '-',
    SIAGA_HARI_3: fields.day3_siaga || '-',
    AWAS_HARI_3: fields.day3_awas || '-',
    ANGIN_HARI_3: fields.day3_angin || '-',
    DINAMIKA_ATMOSFER: stripHtml(fields.dinamika_atmosfer) || '-',
    HIMBAUAN: stripHtml(fields.himbauan) || '-',
    TANGGAL_BUAT: tgl1,
    FORECASTER: fields.forecaster || '-',
    NIP_FORECASTER: fields.nip || '-',
    TTD_URL: '',
    KEPALA_NAMA: KEPALA_STASIUN.nama,
    KEPALA_NIP: KEPALA_STASIUN.nip,
    KEPALA_TTD_URL: '',
  };
}

// POST /api/pdf/preview-harian-puppeteer - Preview & QC Harian PNG via Puppeteer (no TTD/CAP, with QC watermark)
router.post('/preview-harian-puppeteer', requireAuth, async (req, res) => {
  try {
    const body = req.body || {};
    const tglId = body.ID_Tanggal || body.tglId || body.date;
    if (!tglId) return res.status(400).json({ status: 'error', message: 'Tanggal wajib diisi untuk preview' });
    requireDate(tglId);

    const forecaster = body.Forecaster || body.forecaster || '-';
    let nip = body.NIP || body.nip || '-';
    if ((!nip || nip === '-') && forecaster && forecaster !== '-') {
      const fcInfo = await lookupForecasterInfo(forecaster);
      if (fcInfo.nip) {
        nip = fcInfo.nip;
      }
    }

    const payload = buildHarianPuppeteerPayload(tglId, {
      day1_waspada: body.Day1_Waspada,
      day1_siaga: body.Day1_Siaga,
      day1_awas: body.Day1_Awas,
      day1_angin: body.Day1_Angin,
      day2_waspada: body.Day2_Waspada,
      day2_siaga: body.Day2_Siaga,
      day2_awas: body.Day2_Awas,
      day2_angin: body.Day2_Angin,
      day3_waspada: body.Day3_Waspada,
      day3_siaga: body.Day3_Siaga,
      day3_awas: body.Day3_Awas,
      day3_angin: body.Day3_Angin,
      dinamika_atmosfer: body.Dinamika_Atmosfer,
      himbauan: body.Himbauan,
      forecaster,
      nip,
    });

    const statusQC = body.statusQC || 'NEED QC';
    const image = await generateHarianPreviewImage(payload, statusQC);
    res.json({
      status: 'success',
      image,
      fileName: `Peringatan_Dini_${tglId}_${statusQC.replace(/\s+/g, '_')}.png`,
    });
  } catch (err) {
    console.error('Error generating Puppeteer preview:', err.message);
    res.status(500).json({ status: 'error', message: err.message || 'Gagal membuat preview Puppeteer' });
  }
});

// POST /api/pdf/generate-puppeteer - Harian PDF via Puppeteer (async via job queue)
router.post('/generate-puppeteer', requireAuth, async (req, res) => {
  try {
    const { tglId } = req.body;
    if (!tglId) return res.status(400).json({ status: 'error', message: 'tglId required' });
    requireDate(tglId);

    // 1. Fetch data
    const { rows } = await pool.query(
      'SELECT * FROM database_harian WHERE DATE(tgl_id) = $1',
      [tglId]
    );
    if (rows.length === 0) return res.status(404).json({ status: 'error', message: 'Data tidak ditemukan' });

    const data = rows[0];
    if (data.status_qc !== 'QC PASS') {
      return res.json({ status: 'error', message: 'Gagal: Belum QC PASS.' });
    }

    const pdfDir = path.join(__dirname, '..', 'uploads', 'pdfs');
    if (!fs.existsSync(pdfDir)) fs.mkdirSync(pdfDir, { recursive: true });

    const pdfFileName = `PERINGATAN_DINI_${tglId}_puppeteer.pdf`;
    const pdfFilePath = path.join(pdfDir, pdfFileName);

    // 2. Prepare payload (same as GAS version)
    const payload = buildHarianPuppeteerPayload(tglId, data);

    // Fetch Forecaster TTD
    const fcInfo = await lookupForecasterInfo(data.forecaster);
    if (fcInfo.ttd_path) {
      payload.TTD_URL = fcInfo.ttd_path;
    }

    // Fetch Kepala Stasiun TTD
    const ksInfo = await lookupForecasterInfo(KEPALA_STASIUN.nama);
    if (ksInfo.ttd_path) {
      payload.KEPALA_TTD_URL = ksInfo.ttd_path;
    } else {
      const ksResult = await pool.query('SELECT ttd_path FROM forecasters WHERE name ILIKE $1', [`%${KEPALA_STASIUN.nama.split(',')[0]}%`]);
      if (ksResult.rows.length > 0 && ksResult.rows[0].ttd_path) {
        payload.KEPALA_TTD_URL = ksResult.rows[0].ttd_path;
      }
    }

    // 3. Queue the PDF generation job
    const jobId = addJob('pdf', async () => {
      await generateHarianPDF(payload, pdfFilePath);
      // Save to DB
      await pool.query(
        'UPDATE database_harian SET pdf_file_path = $1 WHERE DATE(tgl_id) = $2',
        ['/uploads/pdfs/' + pdfFileName, tglId]
      );
      return { url: '/uploads/pdfs/' + pdfFileName, pdfPath: pdfFileName };
    }, { description: `Harian PDF Puppeteer: ${tglId}`, tglId });
    await auditLog(req, 'pdf.generate_puppeteer', { type: 'harian', tglId, jobId });

    res.json({ status: 'queued', jobId, message: 'PDF sedang di-generate via Puppeteer...' });

  } catch (err) {
    console.error('Error queuing Puppeteer PDF:', err.message);
    res.json({ status: 'error', message: err.toString() });
  }
});

function parsePgOrJsonArray(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.map(v => String(v || '').trim()).filter(Boolean);
  const s = String(val).trim();
  if (!s) return [];
  // JSON array
  if (s.startsWith('[') && s.endsWith(']')) {
    try {
      const arr = JSON.parse(s);
      if (Array.isArray(arr)) return arr.map(v => String(v || '').trim()).filter(Boolean);
    } catch (_) {}
  }
  // PostgreSQL array literal {"item 1","item 2"}
  if (s.startsWith('{') && s.endsWith('}')) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    const items = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if (ch === '\\' && i + 1 < inner.length) {
        cur += inner[++i];
      } else if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        if (cur.trim()) items.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) items.push(cur.trim());
    return items;
  }
  return s.split(/\|\|\||\n/).map(v => v.trim()).filter(Boolean);
}

function cleanNarrativeLine(txt) {
  if (!txt) return '';
  return String(txt)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<(?!\/?(?:b|strong)(?=>|\s))[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/^[\u2022•\-]\s*/, '')
    .trim();
}

function formatPantauanFromData(d) {
  if (!d) return [];
  const items = [];
  if (d.musim) items.push(cleanNarrativeLine(d.musim));
  if (d.regional) items.push(cleanNarrativeLine(d.regional));
  if (Array.isArray(d.sigWeather) && d.sigWeather.length > 0) {
    items.push(d.sigWeather.map(pt => cleanNarrativeLine(pt)).filter(Boolean).join('\n'));
  }
  if (d.kelembaban) items.push(cleanNarrativeLine(d.kelembaban));

  // D. Suhu Muka Laut — text mode vs parameter mode
  if (d.suhuLautMode === 'text') {
    if (d.suhuLautText) items.push(cleanNarrativeLine(d.suhuLautText));
  } else if (d.suhuLaut && (d.suhuLaut.min || d.suhuLaut.max)) {
    items.push(`Suhu muka laut di wilayah NTT umumnya berkisar antara ${d.suhuLaut.min}°C – ${d.suhuLaut.max}°C dengan anomali suhu muka laut di wilayah NTT berkisar antara ${d.suhuLaut.anomaliMin}°C hingga ${d.suhuLaut.anomaliMax}°C.`);
  }

  // E. Tekanan Udara — text mode vs parameter mode
  if (d.tekananMode === 'text') {
    if (d.tekananText) items.push(cleanNarrativeLine(d.tekananText));
  } else if (d.tekanan && (d.tekanan.indoMin || d.tekanan.indoMax)) {
    items.push(`Tekanan udara di wilayah Indonesia pada umumnya berkisar antara ${d.tekanan.indoMin} – ${d.tekanan.indoMax} hPa. Tekanan udara di wilayah Asia berkisar antara ${d.tekanan.asiaMin} – ${d.tekanan.asiaMax} hPa, sedangkan di wilayah Australia berkisar antara ${d.tekanan.ausMin} hPa – ${d.tekanan.ausMax} hPa.`);
  }

  // F. General Condition — text mode vs parameter mode
  if (d.generalMode === 'text') {
    if (d.generalText) items.push(cleanNarrativeLine(d.generalText));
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
    items.push(`Kondisi cuaca secara umum ${genCuaca}${genPotensi}. Suhu udara berkisar dari ${d.general.suhuMin} – ${d.general.suhuMax}°C, kelembaban udara berkisar antara ${d.general.lembapMin} – ${d.general.lembapMax}%.`);
  }
  return items.filter(Boolean);
}

function formatPeriodWeatherCell(p) {
  if (!p || Object.keys(p).length === 0) return null;
  const cuaca = (p.genA && p.genA !== '-')
    ? (p.genB && p.genB !== '-' ? `${p.genA} – ${p.genB}` : p.genA)
    : '-';
  let hujanText = '';
  if (p.rainOn) {
    const stripHujan = (s) => String(s || '').replace(/^Hujan\s+/i, '').trim();
    const rA = (p.rainA && p.rainA !== '-') ? stripHujan(p.rainA) : '';
    const rB = (p.rainB && p.rainB !== '-') ? stripHujan(p.rainB) : '';
    const hujanRange = rA ? (rB && rB !== rA ? `${rA} – ${rB}` : rA) : '';
    const ex = [];
    if (p.petir) ex.push('Petir');
    if (p.angin) ex.push('Angin Kencang');
    const ekstra = ex.length > 0 ? ` disertai ${ex.join(' dan ')}` : '';
    if (hujanRange) hujanText = `\nBerpotensi Hujan ${hujanRange}${ekstra}.`;
  }
  return `Umumnya ${cuaca}.${hujanText}`;
}

function buildMingguanPuppeteerPayload(tglId, { rawJson = {}, dbRow = {}, forecaster = '-', nip = '-', ttdUrl = '' }) {
  const d1 = new Date(tglId);
  const d4 = new Date(d1); d4.setDate(d1.getDate() + 3);
  const d5 = new Date(d1); d5.setDate(d1.getDate() + 4);
  const d7 = new Date(d1); d7.setDate(d1.getDate() + 6);
  const mo = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

  const formatRange = (start, end) => {
    if (start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()) {
      return `${start.getDate()} - ${end.getDate()} ${mo[start.getMonth()]} ${start.getFullYear()}`;
    }
    if (start.getFullYear() === end.getFullYear()) {
      return `${start.getDate()} ${mo[start.getMonth()]} - ${end.getDate()} ${mo[end.getMonth()]} ${end.getFullYear()}`;
    }
    return `${start.getDate()} ${mo[start.getMonth()]} ${start.getFullYear()} - ${end.getDate()} ${mo[end.getMonth()]} ${end.getFullYear()}`;
  };

  const p1_str = (rawJson.dateRanges && rawJson.dateRanges.p1) ? rawJson.dateRanges.p1 : formatRange(d1, d4);
  const p2_str = (rawJson.dateRanges && rawJson.dateRanges.p2) ? rawJson.dateRanges.p2 : formatRange(d5, d7);
  const periodeFull = formatRange(d1, d7).replace(' - ', ' – ');
  const tgl1 = `${d1.getDate()} ${mo[d1.getMonth()]} ${d1.getFullYear()}`;

  const formatCell = (txt) => {
    if (!txt) return '-';
    return String(txt).replace(/\|\|\|/g, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<(?!\/?(?:b|strong)(?=>|\s))[^>]+>/g, '')
      .trim();
  };

  // Dinamika Atmosfer: prefer pantauanData (matches PreviewMingguanModal), fallback to parsed dbRow.pantauan
  let dinamikaLines = formatPantauanFromData(rawJson.pantauanData);
  if (dinamikaLines.length === 0) {
    dinamikaLines = parsePgOrJsonArray(dbRow.pantauan).map(cleanNarrativeLine).filter(Boolean);
  }
  if (dinamikaLines.length === 0) dinamikaLines = ['-'];

  // Peringatan Dini
  let peringatanLines = parsePgOrJsonArray(dbRow.peringatan).map(cleanNarrativeLine).filter(Boolean);
  if (peringatanLines.length === 0) peringatanLines = ['-'];

  // Weather cells: prefer weatherData (uses islandGroups IDs: PTimor, PRote, PSabu, PSumba, PFlores, PAdsole, PAlpan)
  const wd = rawJson.weatherData || {};
  const getGroup = (pascalKey, lowerKey) => wd[pascalKey] || wd[lowerKey] || {};

  return {
    PERIODE: periodeFull,
    HARI_1: tgl1,
    PERIODE1: p1_str,
    PERIODE2: p2_str,
    DINAMIKAATMOSFER: dinamikaLines,
    PERINGATANDINI: peringatanLines,
    PTIMOR1: formatPeriodWeatherCell(getGroup('PTimor', 'timor').p1) || formatCell(dbRow.timor_p1),
    PTIMOR2: formatPeriodWeatherCell(getGroup('PTimor', 'timor').p2) || formatCell(dbRow.timor_p2),
    PROTE1: formatPeriodWeatherCell(getGroup('PRote', 'rote').p1) || formatCell(dbRow.rote_p1),
    PROTE2: formatPeriodWeatherCell(getGroup('PRote', 'rote').p2) || formatCell(dbRow.rote_p2),
    PSABU1: formatPeriodWeatherCell(getGroup('PSabu', 'sabu').p1) || formatCell(dbRow.sabu_p1),
    PSABU2: formatPeriodWeatherCell(getGroup('PSabu', 'sabu').p2) || formatCell(dbRow.sabu_p2),
    PSUMBA1: formatPeriodWeatherCell(getGroup('PSumba', 'sumba').p1) || formatCell(dbRow.sumba_p1),
    PSUMBA2: formatPeriodWeatherCell(getGroup('PSumba', 'sumba').p2) || formatCell(dbRow.sumba_p2),
    PFLORES1: formatPeriodWeatherCell(getGroup('PFlores', 'flores').p1) || formatCell(dbRow.flores_p1),
    PFLORES2: formatPeriodWeatherCell(getGroup('PFlores', 'flores').p2) || formatCell(dbRow.flores_p2),
    PADSOLE1: formatPeriodWeatherCell(getGroup('PAdsole', 'adsole').p1) || formatCell(dbRow.adsole_p1),
    PADSOLE2: formatPeriodWeatherCell(getGroup('PAdsole', 'adsole').p2) || formatCell(dbRow.adsole_p2),
    PALPAN1: formatPeriodWeatherCell(getGroup('PAlpan', 'alpan').p1) || formatCell(dbRow.alpan_p1),
    PALPAN2: formatPeriodWeatherCell(getGroup('PAlpan', 'alpan').p2) || formatCell(dbRow.alpan_p2),
    FORECASTER: forecaster || '-',
    NIPFORECASTER: nip || '-',
    TTD_URL: ttdUrl,
  };
}

// POST /api/pdf/preview-mingguan-puppeteer - Preview & QC Mingguan PNG via Puppeteer (no TTD/CAP, with QC watermark)
router.post('/preview-mingguan-puppeteer', requireAuth, async (req, res) => {
  try {
    const body = req.body || {};
    const tglId = body.date || body.tglId;
    if (!tglId) return res.status(400).json({ status: 'error', message: 'Tanggal wajib diisi untuk preview' });
    requireDate(tglId);

    const forecaster = body.forecaster || '-';
    let nip = body.nip || '-';
    if ((!nip || nip === '-') && forecaster && forecaster !== '-') {
      const fcInfo = await lookupForecasterInfo(forecaster);
      if (fcInfo.nip) {
        nip = fcInfo.nip;
      }
    }

    const peringatanArr = Array.isArray(body.peringatanPoints)
      ? body.peringatanPoints.map(p => (typeof p === 'string' ? p : p.html)).filter(Boolean)
      : body.peringatan;

    const payload = buildMingguanPuppeteerPayload(tglId, {
      rawJson: {
        weatherData: body.weatherData || {},
        pantauanData: body.pantauanData || null,
      },
      dbRow: {
        pantauan: body.pantauanPoints || body.pantauan,
        peringatan: peringatanArr,
      },
      forecaster,
      nip,
    });

    const statusQC = body.statusQC || 'NEED QC';
    const image = await generateMingguanPreviewImage(payload, statusQC);
    res.json({
      status: 'success',
      image,
      fileName: `Prospek_Mingguan_${tglId}_${statusQC.replace(/\s+/g, '_')}.png`,
    });
  } catch (err) {
    console.error('Error generating Mingguan Puppeteer preview:', err.message);
    res.status(500).json({ status: 'error', message: err.message || 'Gagal membuat preview Puppeteer' });
  }
});

// POST /api/pdf/generate-mingguan-puppeteer - Mingguan PDF via Puppeteer (async)
router.post('/generate-mingguan-puppeteer', requireAuth, async (req, res) => {
  try {
    const { tglId } = req.body;
    if (!tglId) return res.status(400).json({ status: 'error', message: 'tglId required' });
    requireDate(tglId);

    const { rows } = await pool.query(
      'SELECT * FROM database_prospek WHERE DATE(tgl_id) = $1',
      [tglId]
    );
    if (rows.length === 0) return res.status(404).json({ status: 'error', message: 'Data tidak ditemukan' });

    const data = rows[0];
    if (data.status_qc !== 'QC PASS') {
      return res.json({ status: 'error', message: 'Gagal: Belum QC PASS.' });
    }

    const pdfDir = path.join(__dirname, '..', 'uploads', 'pdfs');
    if (!fs.existsSync(pdfDir)) fs.mkdirSync(pdfDir, { recursive: true });

    const pdfFileName = `PROSPEK_MINGGUAN_${tglId}_puppeteer.pdf`;
    const pdfFilePath = path.join(pdfDir, pdfFileName);

    let rawJson = {};
    if (data.raw_json) {
      rawJson = typeof data.raw_json === 'string' ? JSON.parse(data.raw_json) : data.raw_json;
    }

    const fcInfo = await lookupForecasterInfo(data.forecaster);
    let nip = fcInfo.nip || '-';
    let ttdUrl = fcInfo.ttd_path || '';

    const payload = buildMingguanPuppeteerPayload(tglId, {
      rawJson,
      dbRow: data,
      forecaster: data.forecaster || '-',
      nip,
      ttdUrl,
    });

    // Queue the job
    const jobId = addJob('pdf', async () => {
      await generateMingguanPDF(payload, pdfFilePath);
      await pool.query(
        'UPDATE database_prospek SET pdf_file_path = $1 WHERE DATE(tgl_id) = $2',
        ['/uploads/pdfs/' + pdfFileName, tglId]
      );
      return { url: '/uploads/pdfs/' + pdfFileName, pdfPath: pdfFileName };
    }, { description: `Mingguan PDF Puppeteer: ${tglId}`, tglId });
    await auditLog(req, 'pdf.generate_puppeteer', { type: 'mingguan', tglId, jobId });

    res.json({ status: 'queued', jobId, message: 'PDF mingguan sedang di-generate via Puppeteer...' });

  } catch (err) {
    console.error('Error queuing Mingguan Puppeteer PDF:', err.message);
    res.json({ status: 'error', message: err.toString() });
  }
});

// GET /api/pdf/job/:jobId - Poll job status
router.get('/job/:jobId', (req, res) => {
  const job = getJob(req.params.jobId);
  if (!job) return res.status(404).json({ status: 'error', message: 'Job not found' });

  res.json({
    status: job.status,
    result: job.result,
    error: job.error,
    meta: job.meta,
    createdAt: job.createdAt,
    completedAt: job.completedAt,
  });
});

module.exports = router;
