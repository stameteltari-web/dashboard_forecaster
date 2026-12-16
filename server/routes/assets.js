const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const auditLog = require('../utils/auditLog');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const net = require('net');
const dns = require('dns').promises;

const CACHE_DIR = path.join(__dirname, '../uploads/atmos_cache');
const CACHE_STALE_MS = 12 * 60 * 60 * 1000; // 12 Hours
const MAX_PROXY_BYTES = Number(process.env.ASSET_PROXY_MAX_BYTES || 5 * 1024 * 1024);
const {
  ALLOWED_PROXY_HOSTS,
  normalizeAllowedHost,
  parseAllowedHostList,
  getEffectiveAllowedHosts,
  validateProxyUrl,
} = require('../utils/assetProxyHelper');

// GET /api/assets (Public)
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM assets LIMIT 1');
    const row = rows[0] || {};
    res.json({
      ...row,
      allowed_hosts: Array.isArray(row.allowed_hosts) ? row.allowed_hosts : [],
      env_allowed_hosts: ALLOWED_PROXY_HOSTS,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/assets (Admin only - Upsert)
router.post('/', requireAuth, async (req, res) => {
  const { items, allowed_hosts, angin_3000ft, angin_3000ft_h1, mjo, olr, sst_analysis, tekanan_udara } = req.body;
  try {
    let validatedHosts = null;
    if (allowed_hosts !== undefined) {
      const { hosts, invalid } = parseAllowedHostList(allowed_hosts);
      if (invalid.length > 0) {
        return res.status(400).json({
          error: `Domain allowlist tidak valid: ${invalid.join(', ')}. Gunakan domain publik (contoh: bmkg.go.id).`
        });
      }
      validatedHosts = hosts;
    }

    const { rows: existing } = await pool.query('SELECT id, allowed_hosts FROM assets LIMIT 1');

    let result;
    if (existing.length > 0) {
      const nextHosts = validatedHosts !== null
        ? validatedHosts
        : (Array.isArray(existing[0].allowed_hosts) ? existing[0].allowed_hosts : []);

      result = await pool.query(
        `UPDATE assets 
         SET items=$1, allowed_hosts=$2, angin_3000ft=$3, angin_3000ft_h1=$4, mjo=$5, olr=$6, sst_analysis=$7, tekanan_udara=$8, updated_at=NOW() 
         WHERE id=$9 RETURNING *`,
        [JSON.stringify(items || []), JSON.stringify(nextHosts), angin_3000ft, angin_3000ft_h1, mjo, olr, sst_analysis, tekanan_udara, existing[0].id]
      );
    } else {
      const nextHosts = validatedHosts !== null ? validatedHosts : [];
      result = await pool.query(
        `INSERT INTO assets (items, allowed_hosts, angin_3000ft, angin_3000ft_h1, mjo, olr, sst_analysis, tekanan_udara) 
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
        [JSON.stringify(items || []), JSON.stringify(nextHosts), angin_3000ft, angin_3000ft_h1, mjo, olr, sst_analysis, tekanan_udara]
      );
    }

    await auditLog(req, 'assets.update', {
      itemCount: Array.isArray(items) ? items.length : 0,
      allowedHosts: result.rows[0].allowed_hosts || [],
    });

    res.json({
      ...result.rows[0],
      allowed_hosts: Array.isArray(result.rows[0].allowed_hosts) ? result.rows[0].allowed_hosts : [],
      env_allowed_hosts: ALLOWED_PROXY_HOSTS,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * Unduh gambar dengan fetch bawaan Node. Batas: tanpa redirect, timeout 20 detik,
 * ukuran maks. MAX_PROXY_BYTES, Content-Type harus image/*.
 */
async function downloadImage(url) {
  const fail = (message, statusCode) => Object.assign(new Error(message), { statusCode });
  let response;
  try {
    response = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(20000),
      headers: { 'User-Agent': 'PortalForecaster/1.0', Accept: 'image/*,*/*;q=0.8' },
    });
  } catch (err) {
    throw fail(err.name === 'TimeoutError' ? 'Sumber tidak merespons (timeout 20 detik)' : `Gagal menghubungi sumber: ${err.message}`, 504);
  }
  if (response.status >= 300 && response.status < 400) throw fail(`Sumber mengalihkan (HTTP ${response.status}); redirect tidak diizinkan`, 502);
  if (!response.ok) throw fail(`Sumber menolak permintaan (HTTP ${response.status})`, 502);

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.startsWith('image/')) {
    response.body?.cancel().catch(() => {});
    throw fail('Content-Type bukan image', 400);
  }
  const tooBig = () => fail(`Ukuran gambar melebihi batas ${MAX_PROXY_BYTES} byte (ASSET_PROXY_MAX_BYTES)`, 413);
  const declared = Number(response.headers.get('content-length') || 0);
  if (declared > MAX_PROXY_BYTES) {
    response.body?.cancel().catch(() => {});
    throw tooBig();
  }

  const chunks = [];
  let total = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_PROXY_BYTES) {
      reader.cancel().catch(() => {});
      throw tooBig();
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

// GET /api/assets/proxy?url=... (Public for dashboard use)
// Proxies and caches external images locally to save bandwidth
router.get('/proxy', async (req, res) => {
  const { url, force } = req.query;
  if (!url) return res.status(400).send('URL is required');

  let filePath = '';
  try {
    const parsedUrl = await validateProxyUrl(url);
    // 0. Ensure directory exists
    if (!fs.existsSync(CACHE_DIR)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
    }

    // 1. Generate unique filename based on URL hash
    const hash = crypto.createHash('md5').update(url).digest('hex');
    
    // Safely parse URL to get extension
    let ext = '.jpg';
    ext = path.extname(parsedUrl.pathname) || '.jpg';
    
    const filename = `${hash}${ext}`;
    filePath = path.resolve(CACHE_DIR, filename);

    // 2. Freshness Check
    let shouldDownload = true;
    if (fs.existsSync(filePath) && force !== 'true') {
      const stats = fs.statSync(filePath);
      const isFresh = (Date.now() - stats.mtimeMs) < CACHE_STALE_MS;
      if (isFresh) shouldDownload = false;
    }

    // 3. Download if needed
    if (shouldDownload) {
      console.log(`🌐 Proxy: Downloading ${url}`);
      // fetch bawaan Node (bukan axios): Cloudflare di dataweb.bmkg.go.id menolak (403) permintaan axios.
      const buf = await downloadImage(url);
      fs.writeFileSync(filePath, buf);
    }

    // 4. Serve the local file
    res.sendFile(filePath);
  } catch (err) {
    console.error('❌ Proxy Error:', err.message);
    
    // Fallback: If download fails but ANY local file exists with this hash, serve it
    if (filePath && fs.existsSync(filePath)) {
      console.log('🔄 Proxy fallback: Serving stale local file');
      return res.sendFile(filePath);
    }
    
    res.status(err.statusCode || 500).json({ 
      error: 'Proxy Error', 
      message: err.message,
      url: url 
    });
  }
});

module.exports = router;
