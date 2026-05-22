const router = require('express').Router();
const pool = require('../db');
const axios = require('axios');
const requireAuth = require('../middleware/requireAuth');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const CACHE_DIR = path.join(__dirname, '../uploads/atmos_cache');

/**
 * Token Replacement Engine (Server-side)
 */
const processPattern = (pattern) => {
  if (!pattern) return '';
  const d = new Date();
  const getInfo = (offset = 0) => {
    const target = new Date();
    target.setUTCDate(target.getUTCDate() + offset);
    const yyyy = String(target.getUTCFullYear());
    const mm = String(target.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(target.getUTCDate()).padStart(2, '0');
    return { yyyy, mm, dd, full: `${yyyy}${mm}${dd}` };
  };

  const today = getInfo(0);
  const tomorrow = getInfo(1);
  const yesterday = getInfo(-1);

  return pattern
    .replace(/{{today}}/g, today.full)
    .replace(/{{tomorrow}}/g, tomorrow.full)
    .replace(/{{yesterday}}/g, yesterday.full)
    .replace(/{{year}}/g, today.yyyy)
    .replace(/{{month}}/g, today.mm)
    .replace(/{{day}}/g, today.dd)
    .replace(/{{prevYear}}/g, yesterday.yyyy)
    .replace(/{{prevMonth}}/g, yesterday.mm);
};

// Helper: Read image from local cache and convert to base64
async function getLocalCachedImagePart(url) {
  try {
    const hash = crypto.createHash('md5').update(url).digest('hex');
    const extensions = ['.jpg', '.png', '.gif', '.jpeg'];
    let filePath = null;
    let foundExt = '.jpg';

    for (const ext of extensions) {
      const p = path.join(CACHE_DIR, `${hash}${ext}`);
      if (fs.existsSync(p)) {
        filePath = p;
        foundExt = ext;
        break;
      }
    }

    if (!filePath) {
      console.warn(`⚠️ Gemini: Local cache miss for hash ${hash} (${url})`);
      return null;
    }

    const buffer = fs.readFileSync(filePath);
    const mimeMap = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif'
    };

    return {
      inline_data: {
        data: buffer.toString('base64'),
        mime_type: mimeMap[foundExt] || 'image/jpeg',
      },
    };
  } catch (err) {
    console.warn(`⚠️ Gemini: Failed to read local image for ${url}:`, err.message);
    return null;
  }
}

// POST /api/ai/analyze (Auth required)
// Accepts { index } to analyze a specific slide
router.post('/analyze', requireAuth, async (req, res) => {
  const { index } = req.body;
  
  try {
    const { rows } = await pool.query('SELECT * FROM assets LIMIT 1');
    if (!rows[0] || !rows[0].items || rows[0].items.length === 0) {
      return res.status(400).json({ error: 'Konfigurasi asset belum diatur.' });
    }

    const assetsRecord = rows[0];
    const items = assetsRecord.items;
    
    // Determine target index (default to 0 if not provided, but frontend should always provide)
    const targetIdx = (index !== undefined && index !== null) ? parseInt(index) : 0;
    if (targetIdx < 0 || targetIdx >= items.length) {
      return res.status(400).json({ error: 'Index slide tidak valid.' });
    }

    const targetItem = items[targetIdx];
    const modelId = "gemini-2.5-flash"; 
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({ error: 'GEMINI_API_KEY tidak ditemukan di environment.' });
    }

    // 1. Prepare image parts for the SINGLE specific image
    const url = processPattern(targetItem.urlPattern);
    const imagePart = await getLocalCachedImagePart(url);

    if (!imagePart) {
      return res.status(400).json({ 
        error: `Gambar untuk "${targetItem.label}" belum tersedia di cache. Silakan tunggu atau refresh carousel.` 
      });
    }

    const parts = [
      {
        text: `
          Anda adalah Meteorologis BMKG profesional di Kupang.
          Analisislah gambar dinamika atmosfer berikut ini: "${targetItem.label}".
          
          Instruksi Khusus:
          1. Jelaskan secara mendalam apa yang terlihat pada gambar ini.
          2. Hubungkan data gambar ini dengan potensi cuaca di wilayah Nusa Tenggara Timur (NTT).
          3. Sampaikan dalam bahasa Indonesia yang sangat profesional, padat, dan informatif (2-3 paragraf).
          4. Jangan memberikan analisis untuk gambar lain yang tidak disertakan.
        `
      },
      imagePart
    ];

    // 2. Call Gemini REST API 
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`;
    console.log(`🚀 Analyzing Slide [${targetIdx}] (${targetItem.label}) using Gemini 2.5...`);

    const response = await axios.post(
      apiUrl,
      { contents: [{ parts }] },
      {
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        timeout: 90000 
      }
    );

    const responseText = response.data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!responseText) {
      throw new Error('Gemini tidak memberikan response teks yang valid.');
    }

    // 3. Update the specific item in the JSONB array
    const updatedItems = [...items];
    updatedItems[targetIdx] = {
      ...updatedItems[targetIdx],
      ai_narrative: responseText,
      ai_updated_at: new Date().toISOString()
    };

    await pool.query(
      'UPDATE assets SET items = $1, updated_at = NOW() WHERE id = $2',
      [JSON.stringify(updatedItems), assetsRecord.id]
    );

    res.json({
      index: targetIdx,
      narrative: responseText,
      updated_at: updatedItems[targetIdx].ai_updated_at,
      label: targetItem.label
    });

  } catch (err) {
    const errorMsg = err.response?.data?.error?.message || err.message;
    console.error('❌ AI Per-Image Analysis failed:', errorMsg);
    res.status(500).json({ error: `Analisis AI Gagal: ${errorMsg}` });
  }
});

module.exports = router;
