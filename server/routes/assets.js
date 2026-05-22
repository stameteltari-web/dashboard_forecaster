const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const axios = require('axios');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const CACHE_DIR = path.join(__dirname, '../uploads/atmos_cache');
const CACHE_STALE_MS = 12 * 60 * 60 * 1000; // 12 Hours

// GET /api/assets (Public)
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM assets LIMIT 1');
    res.json(rows[0] || {});
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/assets (Admin only - Upsert)
router.post('/', requireAuth, async (req, res) => {
  const { items, angin_3000ft, angin_3000ft_h1, mjo, olr, sst_analysis, tekanan_udara } = req.body;
  try {
    const { rows: existing } = await pool.query('SELECT id FROM assets LIMIT 1');
    
    let result;
    if (existing.length > 0) {
      result = await pool.query(
        `UPDATE assets 
         SET items=$1, angin_3000ft=$2, angin_3000ft_h1=$3, mjo=$4, olr=$5, sst_analysis=$6, tekanan_udara=$7, updated_at=NOW() 
         WHERE id=$8 RETURNING *`,
        [JSON.stringify(items || []), angin_3000ft, angin_3000ft_h1, mjo, olr, sst_analysis, tekanan_udara, existing[0].id]
      );
    } else {
      result = await pool.query(
        `INSERT INTO assets (items, angin_3000ft, angin_3000ft_h1, mjo, olr, sst_analysis, tekanan_udara) 
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [JSON.stringify(items || []), angin_3000ft, angin_3000ft_h1, mjo, olr, sst_analysis, tekanan_udara]
      );
    }
    res.json(result.rows[0]);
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
    // 0. Ensure directory exists
    if (!fs.existsSync(CACHE_DIR)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
    }

    // 1. Generate unique filename based on URL hash
    const hash = crypto.createHash('md5').update(url).digest('hex');
    
    // Safely parse URL to get extension
    let ext = '.jpg';
    try {
      const parsedUrl = new URL(url);
      ext = path.extname(parsedUrl.pathname) || '.jpg';
    } catch (e) {
      console.warn('URL parsing for extension failed:', url);
    }
    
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
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36' }
      });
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
    
    res.status(500).json({ 
      error: 'Proxy Error', 
      message: err.message,
      url: url 
    });
  }
});

module.exports = router;
