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
      timeout: 10000,
      maxRedirects: 5,
    });
    const contentType = response.headers['content-type'] || 'image/png';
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

async function generatePDF(html, outputPath) {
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

  // Pre-fetch forecaster TTD from URL (Google Drive)
  const ttdBase64 = await fetchImageAsBase64(payload.TTD_URL);

  // Fallback to URL if local files not found
  if (!kepalaTtdBase64 && payload.KEPALA_TTD_URL) {
    kepalaTtdBase64 = await fetchImageAsBase64(payload.KEPALA_TTD_URL);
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

  const ttdBase64 = await fetchImageAsBase64(payload.TTD_URL);
  if (!kepalaTtdBase64 && payload.KEPALA_TTD_URL) {
    kepalaTtdBase64 = await fetchImageAsBase64(payload.KEPALA_TTD_URL);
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

module.exports = {
  renderTemplate,
  generatePDF,
  generateHarianPDF,
  generateHarianPreviewImage,
  generateMingguanPDF,
  generateMingguanPreviewImage,
  clearCache,
  KEPALA_STASIUN,
};
