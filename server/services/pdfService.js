/**
 * pdfService.js — Puppeteer-based PDF generation.
 * 
 * Runs side-by-side with the existing GAS routes for comparison.
 * Usage:
 *   POST /api/pdf/generate-puppeteer       → Harian PDF via Puppeteer
 *   POST /api/pdf/generate-mingguan-puppeteer → Mingguan PDF via Puppeteer
 */
const puppeteer = require('puppeteer');
const ejs = require('ejs');
const path = require('path');
const fs = require('fs');
const axios = require('axios');
const { PDFDocument } = require('pdf-lib');
const { docView } = require('../utils/metReportDoc');
const { applyAutoFormatToText } = require('../utils/autoFormatHelper');

// Cache compiled templates
const TEMPLATE_DIR = path.join(__dirname, '..', 'templates');
const templateCache = {};

// BMKG Logo as base64 data URI (for embedding in PDF without external requests)
let BMKG_LOGO_BASE64 = null;
function getBmkgLogoBase64() {
  if (!BMKG_LOGO_BASE64) {
    const logoPath = path.join(TEMPLATE_DIR, 'bmkg-logo.png');
    if (fs.existsSync(logoPath)) {
      const logoBuffer = fs.readFileSync(logoPath);
      BMKG_LOGO_BASE64 = `data:image/png;base64,${logoBuffer.toString('base64')}`;
    } else {
      BMKG_LOGO_BASE64 = '';
      console.warn('[PDF] BMKG logo not found at:', logoPath);
    }
  }
  return BMKG_LOGO_BASE64;
}

/**
 * Download an image URL and convert to base64 data URI.
 * Handles Google Drive download links properly.
 */
async function fetchImageAsBase64(url) {
  if (!url) return '';
  if (url.startsWith('data:')) return url;
  
  try {
    const response = await axios.get(url, {
      responseType: 'arraybuffer',
      timeout: 15000,
      maxRedirects: 5,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
    });
    const contentType = response.headers['content-type'] || 'image/png';
    if (contentType.includes('text/html')) {
      console.warn(`[PDF] Fetched HTML instead of image for: ${url}`);
      return '';
    }
    const base64 = Buffer.from(response.data).toString('base64');
    return `data:${contentType};base64,${base64}`;
  } catch (err) {
    console.warn(`[PDF] Failed to fetch image: ${url} - ${err.message}`);
    return '';
  }
}

/**
 * Load a local image file as base64 data URI.
 */
function loadLocalImageBase64(filename) {
  const filePath = path.join(TEMPLATE_DIR, filename);
  if (fs.existsSync(filePath)) {
    const buf = fs.readFileSync(filePath);
    const ext = path.extname(filename).toLowerCase();
    const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png';
    return `data:${mime};base64,${buf.toString('base64')}`;
  }
  console.warn(`[PDF] Local image not found: ${filePath}`);
  return '';
}

// Kepala Stasiun data (hardcoded - can be moved to DB/env later)
const KEPALA_STASIUN = {
  nama: 'Sti Nenotek, S.Si., M. Si',
  nip: '19860623 200801 1 001',
  namaResmi: "Sti Nenot'ek, S.Si., M.Si.", // ejaan di laporan Prakicu dan Siaran Pers
  ttd_url: '',  // Will use local file kepala-ttd.png
  cap_url: '',  // Will use local file cap-stasiun.png
};

function getTemplate(name) {
  const filePath = path.join(TEMPLATE_DIR, `${name}.ejs`);
  return fs.readFileSync(filePath, 'utf-8');
}

function renderTemplate(templateName, data) {
  const filePath = path.join(TEMPLATE_DIR, `${templateName}.ejs`);
  const tpl = getTemplate(templateName);
  return ejs.render(tpl, data, { async: false, filename: filePath });
}

async function generatePDF(html, outputPath, { landscape = false } = {}) {
  let browser;
  try {
    browser = await puppeteer.launch({
      headless: 'new',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
      ]
    });

    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0', timeout: 30000 });

    await page.pdf({
      path: outputPath,
      format: 'A4',
      landscape,
      printBackground: true,
      margin: { top: '0', right: '0', bottom: '0', left: '0' }
    });

    return outputPath;
  } finally {
    if (browser) await browser.close();
  }
}

async function generatePreviewPNG(html) {
  let browser;
  try {
    browser = await puppeteer.launch({
      headless: 'new',
      defaultViewport: { width: 794, height: 1123, deviceScaleFactor: 2 },
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
      ]
    });

    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0', timeout: 30000 });
    const buffer = await page.screenshot({ type: 'png', fullPage: true });
    return `data:image/png;base64,${Buffer.from(buffer).toString('base64')}`;
  } finally {
    if (browser) await browser.close();
  }
}

function buildHarianTemplateData(payload, { kopSuratBase64, ttdBase64, kepalaTtdBase64, capBase64, watermarkText = '' }) {
  const splitNarrative = (text) => {
    if (!text || text === '-') return ['-'];
    return text.split('\n').filter(l => l.trim());
  };

  return {
    ...payload,
    LOGO_URL: getBmkgLogoBase64(),
    KOP_SURAT_URL: kopSuratBase64,
    TTD_URL: ttdBase64,
    KEPALA_NAMA: payload.KEPALA_NAMA || KEPALA_STASIUN.nama,
    KEPALA_NIP: payload.KEPALA_NIP || KEPALA_STASIUN.nip,
    KEPALA_TTD_URL: kepalaTtdBase64,
    CAP_URL: capBase64,
    WATERMARK_TEXT: watermarkText,
    PERIODE_UPPER: (payload.PERIODE || '').toUpperCase(),
    DINAMIKA_LINES: splitNarrative(payload.DINAMIKA_ATMOSFER),
    HIMBAUAN_LINES: splitNarrative(payload.HIMBAUAN),
  };
}

/**
 * Generate Harian (3-day warning) PDF.
 */
async function generateHarianPDF(payload, outputPath) {
  // Load Kepala TTD and CAP from local files first, fallback to URL
  let kepalaTtdBase64 = loadLocalImageBase64('kepala-ttd.png');
  let capBase64 = loadLocalImageBase64('cap-stasiun.png');
  const kopSuratBase64 = loadLocalImageBase64('kop-surat.png');

  // Pre-fetch forecaster TTD from URL or local /uploads/ path
  const ttdBase64 = await resolvePersonTtdBase64(payload.TTD_URL);

  // Fallback to URL if local files not found
  if (!kepalaTtdBase64 && payload.KEPALA_TTD_URL) {
    kepalaTtdBase64 = await resolvePersonTtdBase64(payload.KEPALA_TTD_URL);
  }
  if (!capBase64 && payload.CAP_URL) {
    capBase64 = await fetchImageAsBase64(payload.CAP_URL);
  }

  const templateData = buildHarianTemplateData(payload, {
    kopSuratBase64,
    ttdBase64,
    kepalaTtdBase64,
    capBase64,
  });

  const html = renderTemplate('harian', templateData);
  return generatePDF(html, outputPath);
}

/**
 * Generate Harian Preview & QC PNG via Puppeteer (without TTD/CAP, with QC watermark).
 */
async function generateHarianPreviewImage(payload, statusQC = 'NEED QC') {
  const kopSuratBase64 = loadLocalImageBase64('kop-surat.png');
  const templateData = buildHarianTemplateData(payload, {
    kopSuratBase64,
    ttdBase64: '',
    kepalaTtdBase64: '',
    capBase64: '',
    watermarkText: statusQC || 'NEED QC',
  });

  const html = renderTemplate('harian', templateData);
  return generatePreviewPNG(html);
}

function buildMingguanTemplateData(payload, { kopSuratBase64, ttdBase64, kepalaTtdBase64, capBase64, watermarkText = '' }) {
  const splitNarrative = (text) => {
    if (Array.isArray(text)) return text.filter(l => l && String(l).trim());
    if (!text || text === '-') return ['-'];
    return String(text).split('\n').filter(l => l.trim());
  };

  return {
    ...payload,
    LOGO_URL: getBmkgLogoBase64(),
    KOP_SURAT_URL: kopSuratBase64,
    TTD_URL: ttdBase64,
    KEPALA_NAMA: payload.KEPALA_NAMA || KEPALA_STASIUN.nama,
    KEPALA_NIP: payload.KEPALA_NIP || KEPALA_STASIUN.nip,
    KEPALA_TTD_URL: kepalaTtdBase64,
    CAP_URL: capBase64,
    WATERMARK_TEXT: watermarkText,
    IS_PREVIEW: Boolean(watermarkText),
    DINAMIKA_LINES: splitNarrative(payload.DINAMIKAATMOSFER),
    PERINGATAN_LINES: splitNarrative(payload.PERINGATANDINI),
  };
}

/**
 * Generate Mingguan (weekly prospect) PDF.
 */
async function generateMingguanPDF(payload, outputPath) {
  let kepalaTtdBase64 = loadLocalImageBase64('kepala-ttd.png');
  let capBase64 = loadLocalImageBase64('cap-stasiun.png');
  const kopSuratBase64 = loadLocalImageBase64('kop-surat.png');

  const ttdBase64 = await resolvePersonTtdBase64(payload.TTD_URL);
  if (!kepalaTtdBase64 && payload.KEPALA_TTD_URL) {
    kepalaTtdBase64 = await resolvePersonTtdBase64(payload.KEPALA_TTD_URL);
  }
  if (!capBase64 && payload.CAP_URL) {
    capBase64 = await fetchImageAsBase64(payload.CAP_URL);
  }

  const templateData = buildMingguanTemplateData(payload, {
    kopSuratBase64,
    ttdBase64,
    kepalaTtdBase64,
    capBase64,
  });

  const html = renderTemplate('mingguan', templateData);
  return generatePDF(html, outputPath);
}

/**
 * Generate Mingguan Preview & QC PNG via Puppeteer (without TTD/CAP, with QC watermark).
 */
async function generateMingguanPreviewImage(payload, statusQC = 'NEED QC') {
  const kopSuratBase64 = loadLocalImageBase64('kop-surat.png');
  const templateData = buildMingguanTemplateData(payload, {
    kopSuratBase64,
    ttdBase64: '',
    kepalaTtdBase64: '',
    capBase64: '',
    watermarkText: statusQC || 'NEED QC',
  });

  const html = renderTemplate('mingguan', templateData);
  return generatePreviewPNG(html);
}

function clearCache() {
  Object.keys(templateCache).forEach(k => delete templateCache[k]);
  BMKG_LOGO_BASE64 = null;
}

/**
 * Fetch image URL with browser-like User-Agent (for BMKG/BOM) and optional local cache fallback.
 */
async function fetchFlightAssetBase64(url) {
  if (!url) return '';
  if (url.startsWith('data:')) return url;
  if (url.startsWith('/uploads/')) {
    const localPath = path.join(__dirname, '..', url.replace(/^\//, ''));
    if (fs.existsSync(localPath)) {
      const buf = fs.readFileSync(localPath);
      const ext = path.extname(localPath).toLowerCase();
      const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png';
      return `data:${mime};base64,${buf.toString('base64')}`;
    }
  }
  try {
    const response = await axios.get(url, {
      responseType: 'arraybuffer',
      timeout: 15000,
      maxRedirects: 5,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
    });
    const contentType = response.headers['content-type'] || (url.endsWith('.jpeg') || url.endsWith('.jpg') ? 'image/jpeg' : 'image/png');
    const base64 = Buffer.from(response.data).toString('base64');
    return `data:${contentType};base64,${base64}`;
  } catch (err) {
    console.warn(`[PDF-FLIGHT] Failed to fetch asset: ${url} - ${err.message}`);
    return '';
  }
}

async function resolvePersonTtdBase64(ttdPath) {
  if (!ttdPath) return '';
  if (ttdPath.startsWith('data:')) return ttdPath;
  if (ttdPath.startsWith('http://') || ttdPath.startsWith('https://')) {
    return fetchImageAsBase64(ttdPath);
  }
  const rel = ttdPath.replace(/^\//, '');
  const fullPath = path.join(__dirname, '..', rel);
  if (fs.existsSync(fullPath)) {
    const buf = fs.readFileSync(fullPath);
    const ext = path.extname(fullPath).toLowerCase();
    const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png';
    return `data:${mime};base64,${buf.toString('base64')}`;
  }
  return '';
}

async function prepareFlightDocHtml(payload, renderMode = 'all') {
  const isTextNeeded = renderMode === 'all' || renderMode === 'text';
  const isAssetsNeeded = renderMode === 'all' || renderMode === 'assets';

  const [kopSuratBase64, capBase64, shiftLeaderTtdBase64, forecasterTtdBase64] = isTextNeeded
    ? await Promise.all([
        Promise.resolve(loadLocalImageBase64('kop-surat.png')),
        Promise.resolve(loadLocalImageBase64('cap-stasiun.png')),
        resolvePersonTtdBase64(payload.SHIFT_LEADER_TTD_URL),
        resolvePersonTtdBase64(payload.FORECASTER_TTD_URL),
      ])
    : ['', '', '', ''];

  const rawAssets = isAssetsNeeded && Array.isArray(payload.ASSETS) ? payload.ASSETS : [];
  const resolvedAssets = await Promise.all(
    rawAssets.map(async (asset) => {
      const imgData = asset.base64 || (await fetchFlightAssetBase64(asset.cachedUrl || asset.url));
      return {
        key: asset.key,
        label: asset.label,
        url: asset.url,
        imageDataUri: imgData,
      };
    })
  );

  const templateData = {
    ...payload,
    RENDER_MODE: renderMode,
    KOP_SURAT_URL: kopSuratBase64,
    CAP_URL: capBase64,
    SHIFT_LEADER_TTD_URL: shiftLeaderTtdBase64,
    FORECASTER_TTD_URL: forecasterTtdBase64,
    ASSETS: resolvedAssets,
  };

  return renderTemplate('flight-doc', templateData);
}

async function renderFlightDocHtmlToBuffer(html, compressCharts = false) {
  let browser;
  try {
    browser = await puppeteer.launch({
      headless: 'new',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
      ],
    });
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0', timeout: 45000 });

    if (compressCharts) {
      await page.evaluate(async () => {
        const imgs = Array.from(document.querySelectorAll('img.chart-img'));
        await Promise.all(
          imgs.map(
            (img) =>
              new Promise((resolve) => {
                if (!img.complete || !img.naturalWidth) return resolve();
                try {
                  const maxW = 1400;
                  const maxH = 1000;
                  let w = img.naturalWidth;
                  let h = img.naturalHeight;
                  const ratio = Math.min(maxW / w, maxH / h, 1);
                  w = Math.round(w * ratio);
                  h = Math.round(h * ratio);

                  const canvas = document.createElement('canvas');
                  canvas.width = w;
                  canvas.height = h;
                  const ctx = canvas.getContext('2d');
                  ctx.fillStyle = '#ffffff';
                  ctx.fillRect(0, 0, w, h);
                  ctx.drawImage(img, 0, 0, w, h);
                  const compressed = canvas.toDataURL('image/jpeg', 0.78);
                  img.onload = () => resolve();
                  img.onerror = () => resolve();
                  img.src = compressed;
                } catch {
                  resolve();
                }
              })
          )
        );
      });
    }

    const pdfBytes = await page.pdf({
      preferCSSPageSize: true,
      printBackground: true,
      margin: { top: '0', right: '0', bottom: '0', left: '0' },
    });
    return Buffer.from(pdfBytes);
  } finally {
    if (browser) await browser.close();
  }
}

async function generateFlightDocTextPDFBuffer(payload) {
  const html = await prepareFlightDocHtml(payload, 'text');
  return renderFlightDocHtmlToBuffer(html, false);
}

async function generateFlightDocAssetPDFBuffer(assets) {
  const html = await prepareFlightDocHtml({ ASSETS: assets }, 'assets');
  return renderFlightDocHtmlToBuffer(html, true);
}

async function mergeFlightDocPDFBuffers(textBuffer, assetBuffer) {
  const mergedDoc = await PDFDocument.create();
  if (textBuffer && textBuffer.length > 0) {
    const textDoc = await PDFDocument.load(textBuffer);
    const textPages = await mergedDoc.copyPages(textDoc, textDoc.getPageIndices());
    textPages.forEach((p) => mergedDoc.addPage(p));
  }
  if (assetBuffer && assetBuffer.length > 0) {
    const assetDoc = await PDFDocument.load(assetBuffer);
    const assetPages = await mergedDoc.copyPages(assetDoc, assetDoc.getPageIndices());
    assetPages.forEach((p) => mergedDoc.addPage(p));
  }
  const mergedBytes = await mergedDoc.save();
  return Buffer.from(mergedBytes);
}

async function generateFlightDocPDF(payload, outputPath, existingAssetPdfBase64 = '') {
  const textBuffer = await generateFlightDocTextPDFBuffer(payload);
  let assetBuffer;
  let assetPdfBase64 = existingAssetPdfBase64 || '';

  if (assetPdfBase64) {
    assetBuffer = Buffer.from(assetPdfBase64, 'base64');
  } else {
    assetBuffer = await generateFlightDocAssetPDFBuffer(payload.ASSETS || []);
    assetPdfBase64 = assetBuffer.toString('base64');
  }

  const mergedBuffer = await mergeFlightDocPDFBuffers(textBuffer, assetBuffer);
  fs.writeFileSync(outputPath, mergedBuffer);

  return {
    outputPath,
    pdfBase64: mergedBuffer.toString('base64'),
    assetPdfBase64,
  };
}

async function generateFlightDocPreviewPDF(payload, existingAssetPdfBase64 = '') {
  if (existingAssetPdfBase64) {
    const textBuffer = await generateFlightDocTextPDFBuffer(payload);
    const assetBuffer = Buffer.from(existingAssetPdfBase64, 'base64');
    const mergedBuffer = await mergeFlightDocPDFBuffers(textBuffer, assetBuffer);
    return `data:application/pdf;base64,${mergedBuffer.toString('base64')}`;
  }
  const html = await prepareFlightDocHtml(payload, 'all');
  const pdfBuffer = await renderFlightDocHtmlToBuffer(html, true);
  return `data:application/pdf;base64,${pdfBuffer.toString('base64')}`;
}

function loadUploadImageBase64(relOrUrl) {
  if (!relOrUrl) return '';
  if (relOrUrl.startsWith('data:')) return relOrUrl;
  const cleanRel = relOrUrl.replace(/^\/+/, '');
  const fullPath = path.join(__dirname, '..', cleanRel);
  if (!fs.existsSync(fullPath)) return '';
  const buf = fs.readFileSync(fullPath);
  const ext = path.extname(fullPath).toLowerCase();
  const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png';
  return `data:${mime};base64,${buf.toString('base64')}`;
}

async function generateAerodromeWarningPDF(data, outputPath) {
  const narrativeHtml = await applyAutoFormatToText(data.narrativeText || '', 'aerodrome');
  const remarkHtml = await applyAutoFormatToText(data.remarkTrend || '', 'aerodrome');

  const [verifikatorTtdUrl, forecasterTtdUrl] = await Promise.all([
    resolvePersonTtdBase64(data.verifikatorTtd),
    resolvePersonTtdBase64(data.forecasterTtd),
  ]);

  const html = renderTemplate('aerodrome-warning', {
    ...data,
    KOP_SURAT_URL: loadLocalImageBase64('kop-surat.png'),
    VERIFIKATOR_TTD_URL: verifikatorTtdUrl,
    FORECASTER_TTD_URL: forecasterTtdUrl,
    narrativeHtml,
    remarkHtml,
  });

  let browser;
  try {
    browser = await puppeteer.launch({
      headless: 'new',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
      ],
    });
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0', timeout: 45000 });
    await page.pdf({
      path: outputPath,
      preferCSSPageSize: true,
      printBackground: true,
      margin: { top: '0', right: '0', bottom: '0', left: '0' },
    });
    return outputPath;
  } finally {
    if (browser) await browser.close();
  }
}

// ── Info Cuaca Kawasan G. Lewotobi Laki-Laki (A4, 1 halaman) ────────────────
// fontPt & radarMm = ukuran terbesar; skrip di template mengecilkannya sampai muat 1 halaman dengan ruang kosong di bawah TTD.
async function buildLewotobiHtml(data) {
  const forecasterTtd = await resolvePersonTtdBase64(data.forecasterTtd);
  return renderTemplate('lewotobi', {
    ...data,
    rekomendasi: data.rekomendasi || [],
    keterangan: data.keterangan || [],
    radarSrc: loadUploadImageBase64(data.radarSrc),
    fontPt: 10.5,
    radarMm: data.mode === 'PD' ? 84 : 100,
    KOP_SURAT_URL: loadLocalImageBase64('kop-surat.png'),
    CAP_URL: loadLocalImageBase64('cap-stasiun.png'),
    KEPALA_TTD_URL: loadLocalImageBase64('kepala-ttd.png'),
    KEPALA_NAMA: KEPALA_STASIUN.nama,
    KEPALA_NIP: KEPALA_STASIUN.nip,
    FORECASTER_TTD_URL: forecasterTtd,
  });
}

async function generateLewotobiPDF(data, outputPath) {
  const html = await buildLewotobiHtml(data);
  return generatePDF(html, outputPath);
}

async function generateLewotobiPreview(data) {
  const html = await buildLewotobiHtml(data);
  return generatePreviewPNG(html);
}

// ── MET REPORT / SPECIAL REPORT (A4, 1 halaman). data: { fields, observer, ttdPath, fileName } ────────
/** reports: [{ fields, observer, ttdPath }]. gabungan = A4 mendatar, 2 laporan per halaman (generatePDF dengan landscape). */
async function buildMetReportHtml({ reports, fileName, gabungan = false }) {
  const paths = [...new Set(reports.map((r) => r.ttdPath).filter(Boolean))];
  const ttds = await Promise.all(paths.map((p) => resolvePersonTtdBase64(p)));
  return renderTemplate('met-report', {
    reports: reports.map((r) => ({ f: docView(r.fields), observer: r.observer, ttd: ttds[paths.indexOf(r.ttdPath)] ? paths.indexOf(r.ttdPath) : -1 })),
    ttds: ttds.map((t) => t || ''),
    fileName,
    gabungan,
    LOGO_URL: getBmkgLogoBase64(),
  });
}

// ── Metar Document (A4, bisa beberapa halaman). data: { bulan, periode, observer, ttdPath, via, rows[{type,text}] } ──
async function buildMetarDocHtml({ ttdPath, ...data }) {
  return renderTemplate('metar-doc', { ...data, TTD_URL: await resolvePersonTtdBase64(ttdPath) });
}

// ── Laporan verifikasi prakicu bulanan (A4, beberapa halaman). TTD dikosongkan untuk tanda tangan basah. ──
function buildPrakicuReportHtml({ rekap, katim, today }) {
  return renderTemplate('prakicu-verifikasi', {
    r: rekap,
    today,
    katim,
    kepala: { nama: KEPALA_STASIUN.namaResmi, nip: KEPALA_STASIUN.nip },
    KOP_SURAT_URL: loadLocalImageBase64('kop-surat.png'),
  });
}

module.exports = {
  buildMetarDocHtml,
  buildPrakicuReportHtml,
  buildMetReportHtml,
  renderTemplate,
  generatePDF,
  generateHarianPDF,
  generateHarianPreviewImage,
  generateMingguanPDF,
  generateMingguanPreviewImage,
  generateFlightDocPDF,
  generateFlightDocPreviewPDF,
  generateFlightDocTextPDFBuffer,
  generateFlightDocAssetPDFBuffer,
  mergeFlightDocPDFBuffers,
  generateAerodromeWarningPDF,
  generateLewotobiPDF,
  generateLewotobiPreview,
  clearCache,
  KEPALA_STASIUN,
};
