const axios = require('axios');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const url = 'https://web-meteo.bmkg.go.id//media/data/bmkg/Angin3000ft/Streamline_20260409070000.jpg';
const CACHE_DIR = path.join(__dirname, '../uploads/atmos_cache');

async function test() {
  try {
    if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
    
    const hash = crypto.createHash('md5').update(url).digest('hex');
    const u = new URL(url);
    const ext = path.extname(u.pathname) || '.jpg';
    const filename = `${hash}${ext}`;
    const filePath = path.join(CACHE_DIR, filename);

    console.log('Testing fetch for:', url);
    const response = await axios.get(url, { responseType: 'arraybuffer', timeout: 5000 });
    console.log('Fetch success, status:', response.status);
    
    fs.writeFileSync(filePath, Buffer.from(response.data));
    console.log('File written to:', filePath);
    
  } catch (err) {
    console.error('Test failed:', err.message);
    if (err.response) console.error('Response status:', err.response.status);
  }
}

test();
