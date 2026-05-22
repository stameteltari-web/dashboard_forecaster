const router = require('express').Router();
const pool = require('../db');
const path = require('path');
const fs = require('fs');
const axios = require('axios');
const { execFile } = require('child_process');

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
router.post('/generate', async (req, res) => {
  try {
    const { tglId } = req.body;
    if (!tglId) return res.status(400).json({ status: 'error', message: 'tglId required' });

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

    // Fetch TTD URL from forecasters table
    const fcResult = await pool.query('SELECT ttd_path FROM forecasters WHERE name = $1', [data.forecaster]);
    if (fcResult.rows.length > 0) {
      payload.TTD_URL = fcResult.rows[0].ttd_path || '';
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
router.post('/convert-png', async (req, res) => {
  try {
    const { tglId, type = 'harian' } = req.body;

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
  } catch (err) {
    console.error('Error converting PDF to PNG:', err);
    res.json({ status: 'error', message: err.toString() });
  }
});

// POST /api/pdf/generate-mingguan - uses GAS for Mingguan
router.post('/generate-mingguan', async (req, res) => {
  try {
    const { tglId } = req.body;
    if (!tglId) return res.status(400).json({ status: 'error', message: 'tglId required' });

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

    let fcResult = await pool.query('SELECT nip, ttd_path FROM forecasters WHERE name = $1', [data.forecaster]);
    let nip = fcResult.rows.length > 0 ? fcResult.rows[0].nip : '-';
    let ttdUrl = fcResult.rows.length > 0 ? fcResult.rows[0].ttd_path : '';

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
const { generateHarianPDF, generateMingguanPDF, KEPALA_STASIUN } = require('../services/pdfService');
const { addJob, getJob } = require('../services/jobQueue');

// POST /api/pdf/generate-puppeteer - Harian PDF via Puppeteer (async via job queue)
router.post('/generate-puppeteer', async (req, res) => {
  try {
    const { tglId } = req.body;
    if (!tglId) return res.status(400).json({ status: 'error', message: 'tglId required' });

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

    const payload = {
      PERIODE: `${d1.getDate()}-${d3.getDate()} ${mo[d1.getMonth()]} ${d1.getFullYear()}`,
      HARI_1: tgl1, HARI_2: tgl2, HARI_3: tgl3,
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
      TTD_URL: '',
      KEPALA_NAMA: KEPALA_STASIUN.nama,
      KEPALA_NIP: KEPALA_STASIUN.nip,
      KEPALA_TTD_URL: '',
    };

    // Fetch Forecaster TTD
    const fcResult = await pool.query('SELECT ttd_path FROM forecasters WHERE name = $1', [data.forecaster]);
    if (fcResult.rows.length > 0) {
      const ttdPath = fcResult.rows[0].ttd_path;
      if (ttdPath) {
        payload.TTD_URL = ttdPath.startsWith('http') ? ttdPath : `${req.protocol}://${req.get('host')}${ttdPath}`;
      }
    }

    // Fetch Kepala Stasiun TTD
    const ksResult = await pool.query('SELECT ttd_path FROM forecasters WHERE name ILIKE $1', [`%${KEPALA_STASIUN.nama.split(',')[0]}%`]);
    if (ksResult.rows.length > 0 && ksResult.rows[0].ttd_path) {
      const ksTtd = ksResult.rows[0].ttd_path;
      payload.KEPALA_TTD_URL = ksTtd.startsWith('http') ? ksTtd : `${req.protocol}://${req.get('host')}${ksTtd}`;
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

    res.json({ status: 'queued', jobId, message: 'PDF sedang di-generate via Puppeteer...' });

  } catch (err) {
    console.error('Error queuing Puppeteer PDF:', err.message);
    res.json({ status: 'error', message: err.toString() });
  }
});

// POST /api/pdf/generate-mingguan-puppeteer - Mingguan PDF via Puppeteer (async)
router.post('/generate-mingguan-puppeteer', async (req, res) => {
  try {
    const { tglId } = req.body;
    if (!tglId) return res.status(400).json({ status: 'error', message: 'tglId required' });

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

    // Prepare payload (same as GAS version)
    const d1 = new Date(tglId);
    let rawJson = {};
    if (data.raw_json) {
      rawJson = typeof data.raw_json === 'string' ? JSON.parse(data.raw_json) : data.raw_json;
    }

    const mo = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

    let p1_str = "-", p2_str = "-";
    if (rawJson.dateRanges && rawJson.dateRanges.p1) {
      p1_str = rawJson.dateRanges.p1;
      p2_str = rawJson.dateRanges.p2;
    } else {
      const d4 = new Date(d1); d4.setDate(d1.getDate() + 3);
      const d5 = new Date(d1); d5.setDate(d1.getDate() + 4);
      const d7 = new Date(d1); d7.setDate(d1.getDate() + 6);
      p1_str = `${d1.getDate()}-${d4.getDate()} ${mo[d1.getMonth()]} ${d1.getFullYear()}`;
      p2_str = `${d5.getDate()}-${d7.getDate()} ${mo[d5.getMonth()]} ${d5.getFullYear()}`;
    }

    const tgl1 = `${d1.getDate()} ${mo[d1.getMonth()]} ${d1.getFullYear()}`;

    const formatCell = (txt) => {
      if (!txt) return "-";
      return txt.replace(/\|\|\|/g, '\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<(?!\/?(?:b|strong)(?=>|\s))[^>]+>/g, '')
        .trim();
    };

    let fcResult = await pool.query('SELECT nip, ttd_path FROM forecasters WHERE name = $1', [data.forecaster]);
    let nip = fcResult.rows.length > 0 ? fcResult.rows[0].nip : '-';
    let ttdUrl = '';
    if (fcResult.rows.length > 0 && fcResult.rows[0].ttd_path) {
      const tp = fcResult.rows[0].ttd_path;
      ttdUrl = tp.startsWith('http') ? tp : `${req.protocol}://${req.get('host')}${tp}`;
    }

    const payload = {
      PERIODE: `${p1_str.split(' ')[0]} - ${p2_str.split(' ').slice(1).join(' ')}`,
      HARI_1: tgl1,
      PERIODE1: p1_str,
      PERIODE2: p2_str,
      DINAMIKAATMOSFER: formatCell(data.pantauan),
      PERINGATANDINI: formatCell(data.peringatan),
      PTIMOR1: formatCell(data.timor_p1), PTIMOR2: formatCell(data.timor_p2),
      PROTE1: formatCell(data.rote_p1), PROTE2: formatCell(data.rote_p2),
      PSABU1: formatCell(data.sabu_p1), PSABU2: formatCell(data.sabu_p2),
      PSUMBA1: formatCell(data.sumba_p1), PSUMBA2: formatCell(data.sumba_p2),
      PFLORES1: formatCell(data.flores_p1), PFLORES2: formatCell(data.flores_p2),
      PADSOLE1: formatCell(data.adsole_p1), PADSOLE2: formatCell(data.adsole_p2),
      PALPAN1: formatCell(data.alpan_p1), PALPAN2: formatCell(data.alpan_p2),
      FORECASTER: data.forecaster || '-',
      NIPFORECASTER: nip,
      TTD_URL: ttdUrl,
    };

    // Queue the job
    const jobId = addJob('pdf', async () => {
      await generateMingguanPDF(payload, pdfFilePath);
      await pool.query(
        'UPDATE database_prospek SET pdf_file_path = $1 WHERE DATE(tgl_id) = $2',
        ['/uploads/pdfs/' + pdfFileName, tglId]
      );
      return { url: '/uploads/pdfs/' + pdfFileName, pdfPath: pdfFileName };
    }, { description: `Mingguan PDF Puppeteer: ${tglId}`, tglId });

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
