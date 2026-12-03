const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const auditLog = require('../utils/auditLog');
const axios = require('axios');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const net = require('net');
const dns = require('dns').promises;

const CACHE_DIR = path.join(__dirname, '../uploads/atmos_cache');
const CACHE_STALE_MS = 12 * 60 * 60 * 1000; // 12 Hours
const MAX_PROXY_BYTES = Number(process.env.ASSET_PROXY_MAX_BYTES || 5 * 1024 * 1024);
const ALLOWED_PROXY_HOSTS = (process.env.ASSET_PROXY_ALLOWED_HOSTS || '')
  .split(',')
  .map(host => host.trim().toLowerCase())
  .filter(Boolean);

const DOMAIN_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

function normalizeAllowedHost(rawHost) {
  if (typeof rawHost !== 'string') return null;
  let candidate = rawHost.trim().toLowerCase();
  if (!candidate) return null;

  if (candidate.includes('://')) {
    try {
      candidate = new URL(candidate).hostname.toLowerCase();
    } catch {
      return null;
    }
  } else {
    candidate = candidate.split('/')[0].split(':')[0].trim();
  }

  if (
    !candidate ||
    candidate === 'localhost' ||
    candidate.endsWith('.localhost') ||
    net.isIP(candidate) !== 0 ||
    !DOMAIN_REGEX.test(candidate)
  ) {
    return null;
  }
  return candidate;
}

function parseAllowedHostList(list) {
  if (!Array.isArray(list)) return { hosts: [], invalid: [] };
  const hosts = [];
  const invalid = [];
  const seen = new Set();

  for (const raw of list) {
    if (typeof raw === 'string' && !raw.trim()) continue;
    const normalized = normalizeAllowedHost(raw);
    if (!normalized) {
      invalid.push(String(raw));
      continue;
    }
    if (!seen.has(normalized)) {
      seen.add(normalized);
      hosts.push(normalized);
    }
  }
  return { hosts, invalid };
}

async function getDbAllowedHosts() {
  try {
    const { rows } = await pool.query('SELECT allowed_hosts FROM assets LIMIT 1');
    const raw = rows[0]?.allowed_hosts;
    if (!Array.isArray(raw)) return [];
    return raw.map(normalizeAllowedHost).filter(Boolean);
  } catch {
    return [];
  }
}

async function getEffectiveAllowedHosts() {
  const dbHosts = await getDbAllowedHosts();
  return Array.from(new Set([...ALLOWED_PROXY_HOSTS, ...dbHosts]));
}

function isPrivateIPv4(address) {
  const parts = address.split('.').map(Number);
  if (parts.length !== 4 || parts.some(n => Number.isNaN(n))) return true;
  const [a, b] = parts;
  return (
    a === 10 ||
    a === 127 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254) ||
    a === 0
  );
}

function isPrivateIPv6(address) {
  const normalized = address.toLowerCase();
  return normalized === '::1' || normalized.startsWith('fc') || normalized.startsWith('fd') || normalized.startsWith('fe80');
}

async function validateProxyUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch (err) {
    const e = new Error('URL tidak valid');
    e.statusCode = 400;
    throw e;
  }

  if (parsed.protocol !== 'https:') {
    const e = new Error('Hanya URL HTTPS yang diizinkan');
    e.statusCode = 400;
    throw e;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
    const e = new Error('Host lokal tidak diizinkan');
    e.statusCode = 400;
    throw e;
  }

  const effectiveAllowedHosts = await getEffectiveAllowedHosts();
  if (
    effectiveAllowedHosts.length > 0 &&
    !effectiveAllowedHosts.some(host => hostname === host || hostname.endsWith(`.${host}`))
  ) {
    const e = new Error('Host tidak termasuk allowlist');
    e.statusCode = 400;
    throw e;
  }

  const records = await dns.lookup(hostname, { all: true });
  if (records.some(record =>
    (record.family === 4 && isPrivateIPv4(record.address)) ||
    (record.family === 6 && isPrivateIPv6(record.address))
  )) {
    const e = new Error('Private network target tidak diizinkan');
    e.statusCode = 400;
    throw e;
  }

  return parsed;
}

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
      const response = await axios.get(url, { 
        responseType: 'arraybuffer', 
        timeout: 20000,
        maxRedirects: 0,
        maxContentLength: MAX_PROXY_BYTES,
        headers: { 'User-Agent': 'PortalForecaster/1.0' },
        validateStatus: status => status >= 200 && status < 300
      });
      const contentType = response.headers['content-type'] || '';
      if (!contentType.startsWith('image/')) {
        return res.status(400).json({ error: 'Proxy Error', message: 'Content-Type bukan image' });
      }
      fs.writeFileSync(filePath, Buffer.from(response.data));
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
