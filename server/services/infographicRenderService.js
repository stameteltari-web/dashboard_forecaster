/**
 * infographicRenderService.js — Render infografis EJS arsip (HTML) dan ekspor PNG via Puppeteer.
 * Dipakai: routes/dashboard.js (preview, Unduh PNG, Unduh Semua) dan routes/sosmed.js (URL publik untuk n8n).
 */
const fs = require('fs');
const path = require('path');
const ejs = require('ejs');
const puppeteer = require('puppeteer');
const PQueueModule = require('p-queue');
const PQueue = PQueueModule.default || PQueueModule;
const pool = require('../db');
const { getTableForType } = require('../utils/tableHelper');
const { enrichInfographicData, buildInfographicAssets } = require('../utils/infographicDataEnricher');
const { getPhenomenonRules, resolvePhenomenonImages } = require('../utils/infographicPhenomena');
const { resolveRenderGroup, applyEventBackground } = require('./infographicGroupService');
const { embedLibraryImages } = require('./infographicImageService');

function toIsoDateString(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
  }
  const m = String(value || '').match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : '';
}

let cachedLogoDataUri = null;
function getBmkgLogoDataUri() {
  if (cachedLogoDataUri !== null) return cachedLogoDataUri;
  const logoPath = path.join(__dirname, '..', 'templates', 'bmkg-logo.png');
  if (fs.existsSync(logoPath)) {
    cachedLogoDataUri = `data:image/png;base64,${fs.readFileSync(logoPath).toString('base64')}`;
  } else {
    cachedLogoDataUri = '';
  }
  return cachedLogoDataUri;
}

// Mode warna slide: 'biru' (bawaan) atau 'putih'. Hanya slide yang menandai <html data-theme-aware>
// yang berubah; slide lain tetap warna aslinya.
const THEMES = ['biru', 'putih'];
function normalizeTheme(value) {
  return THEMES.includes(value) ? value : 'biru';
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/**
 * Render semua slide aktif untuk satu baris arsip (dipakai preview modal & ekspor PNG).
 * Hasil: { slides: [{ id, slideName, html }], missingImages, phenomenonImages: [{ id, label, src }], tglId }
 */
async function renderArchiveSlides(body, { baseUrl = '' } = {}) {
    const { type, recordId, tglId, groupId, theme } = body || {};
    const table = getTableForType(type);

    // Halaman dari grup terpilih (kosong = grup bawaan); grup event = halaman grup dasar + latar event.
    const resolved = await resolveRenderGroup(type, groupId);
    if (resolved.slides.length === 0) {
      throw httpError(404, `Belum ada slide Infografis EJS aktif untuk produk "${type}". Atur di Admin > Infografis.`);
    }

    let rowData = null;
    if (type === 'aerodrome' || type === 'flight' || type === 'nowcasting' || type === 'lewotobi' || type === 'siaran-pers') {
      const { rows } = await pool.query(`SELECT * FROM ${table} WHERE id = $1 LIMIT 1`, [recordId]);
      rowData = rows[0] || null;
    } else {
      const { rows } = await pool.query(`SELECT * FROM ${table} WHERE DATE(tgl_id) = $1 LIMIT 1`, [tglId || recordId]);
      rowData = rows[0] || null;
    }

    if (!rowData) {
      throw httpError(404, 'Data arsip tidak ditemukan.');
    }

    return renderSlidesForRow(type, rowData, resolved, { baseUrl, theme });
}

/**
 * Render slide aktif untuk satu baris data (dari DB, atau baris sementara dari isian form
 * yang belum disimpan, mis. preview Bandara). Server tetap yang merender; client tidak mengirim HTML.
 */
async function renderSlidesForRow(type, rowData, resolved = null, { baseUrl = '', groupId, theme } = {}) {
    const slideTheme = normalizeTheme(theme);
    if (!resolved) resolved = await resolveRenderGroup(type, groupId);
    const { slides, group, background } = resolved;
    if (slides.length === 0) {
      throw httpError(404, `Belum ada slide Infografis EJS aktif untuk produk "${type}". Aktifkan di Admin > Infografis.`);
    }

    const logoUrl = getBmkgLogoDataUri();

    let assetRow = {};
    try {
      const assetRes = await pool.query('SELECT * FROM assets LIMIT 1');
      assetRow = assetRes.rows[0] || {};
    } catch (assetErr) {
      console.warn('[Dashboard Infographic] Gagal memuat tabel assets:', assetErr.message);
    }

    // Gambar fenomena (slide Dinamika): upload manual → konfigurasi form → tanpa gambar.
    let enriched = enrichInfographicData(type, rowData);
    let missingImages = [];
    let phenomenonImages = [];
    const phenomenonRules = getPhenomenonRules(type);
    if (phenomenonRules.length && Array.isArray(enriched.dinamika_list) && enriched.dinamika_list.length) {
      const phen = await resolvePhenomenonImages({
        formId: type,
        tglId: toIsoDateString(rowData.tgl_id),
        points: enriched.dinamika_list,
        assetRow,
      });
      missingImages = phen.missing;
      phenomenonImages = phen.available;
      enriched = enrichInfographicData(type, rowData, {
        phenomenonRules,
        phenomenonImages: phen.images,
      });
    }

    // Konteks disamakan dengan preview editor admin (data, computed, assets, formId).
    // Spread enriched + LOGO_URL dipertahankan untuk template lama.
    const context = {
      ...enriched,
      LOGO_URL: logoUrl,
      data: rowData,
      computed: enriched,
      assets: buildInfographicAssets({
        assetRow,
        logoDataUri: logoUrl,
        baseUrl,
      }),
      formId: type,
      theme: slideTheme,
    };

    const rendered = slides
      .map((slide) => {
        const html = applyEventBackground(embedLibraryImages(ejs.render(slide.ejs_content, context)), background, slide.id);
        return {
          id: slide.id,
          slideName: slide.slide_name,
          html,
        };
      })
      // Slide bersyarat (mis. halaman Dinamika ke-4 saat poin sedikit) menghasilkan HTML kosong → dilewati.
      .filter((slide) => String(slide.html || '').trim() !== '');

    return {
      slides: rendered,
      missingImages,
      // Hanya gambar yang benar-benar tampil di grup slide ini.
      phenomenonImages: phenomenonImages.filter((p) => rendered.some((slide) => slide.html.includes(p.src))),
      tglId: toIsoDateString(rowData.tgl_id),
      group,
      theme: slideTheme,
      // true bila ada slide yang mendukung mode biru/putih → client menampilkan toggle.
      themeSupported: rendered.some((slide) => /<html[^>]*\bdata-theme-aware\b/i.test(slide.html)),
    };
}

// Satu Chromium untuk banyak slide; antrean konkurensi 1 agar server tidak kehabisan memori.
const pngQueue = new PQueue({ concurrency: 1 });

/** URL relatif (/api/assets/proxy, /uploads) diarahkan ke server ini sendiri. */
function withSelfBase(html) {
  const selfBase = `http://127.0.0.1:${process.env.PORT || 8000}/`;
  return /<head[^>]*>/i.test(html)
    ? html.replace(/<head([^>]*)>/i, `<head$1><base href="${selfBase}">`)
    : `<base href="${selfBase}">${html}`;
}

/** Render slide [{ id, slideName, html }] → [{ id, slideName, png: Buffer }] (1080×1350). */
function renderSlidesToPng(slides) {
  return pngQueue.add(async () => {
    let browser;
    try {
      browser = await puppeteer.launch({
        headless: 'new',
        defaultViewport: { width: 1080, height: 1350, deviceScaleFactor: 1 },
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
      });
      const out = [];
      for (const slide of slides) {
        // Tab baru per slide: pada Chromium Alpine (Docker), setContent kedua di tab yang sama
        // tidak pernah memicu networkidle0 → "Navigation timeout" untuk slide ke-2 dst.
        const page = await browser.newPage();
        try {
          await page.setContent(withSelfBase(slide.html), { waitUntil: 'networkidle0', timeout: 30000 });
          await page.evaluate(() => (document.fonts ? document.fonts.ready : null));
          const png = Buffer.from(await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 1080, height: 1350 } }));
          out.push({ id: slide.id, slideName: slide.slideName, png });
        } finally {
          await page.close().catch(() => {});
        }
      }
      return out;
    } finally {
      if (browser) await browser.close();
    }
  });
}

/** Nama file aman: "01-PD3_KV_Cover.png". */
function slideFileName(index, slideName) {
  const slug = String(slideName || 'slide').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/[_-]{2,}/g, '_').replace(/^[_-]+|[_-]+$/g, '') || 'slide';
  return `${String(index + 1).padStart(2, '0')}-${slug}.png`;
}

/**
 * Render semua slide aktif → PNG → penyimpanan publik (R2 / uploads). Untuk payload n8n sosmed.
 * Hasil: { images: [{ order, slide_id, slide_name, url }], storage, missingImages }
 */
async function publishArchiveInfographics({ type, tglId, recordId, groupId, theme, baseUrl = '' }) {
  const { putPublicObject } = require('./publicStorage');
  const result = await renderArchiveSlides({ type, tglId, recordId, groupId, theme }, { baseUrl });
  if (!result.slides.length) return { images: [], storage: null, missingImages: result.missingImages };
  const pngs = await renderSlidesToPng(result.slides);
  const images = [];
  // Produk per terbitan (recordId) punya folder sendiri agar terbitan lain di tanggal yang sama tidak tertimpa.
  const folder = `infografis/${type}/${result.tglId}${recordId ? `/${recordId}` : ''}`;
  let storage = null;
  for (let i = 0; i < pngs.length; i++) {
    const p = pngs[i];
    const saved = await putPublicObject(`${folder}/${slideFileName(i, p.slideName)}`, p.png, 'image/png');
    storage = saved.mode;
    images.push({ order: i + 1, slide_id: p.id, slide_name: p.slideName, url: saved.url });
  }
  return { images, storage, missingImages: result.missingImages, group: result.group };
}

module.exports = {
  renderSlidesForRow,
  normalizeTheme,
  httpError,
  publishArchiveInfographics,
  toIsoDateString,
  renderArchiveSlides,
  renderSlidesToPng,
  slideFileName,
};
