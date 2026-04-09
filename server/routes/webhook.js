const router = require('express').Router();
const pool = require('../db');

// POST /api/webhook/callback - replaces GAS doPost(e)
router.post('/callback', async (req, res) => {
  try {
    const { tglId, status, key } = req.body;

    // Validate secret key
    if (key !== process.env.N8N_SECRET_KEY) {
      return res.status(401).send('Unauthorized');
    }

    // Update status sosmed
    await pool.query(
      'UPDATE database_harian SET status_sosmed = $1 WHERE tgl_id = $2',
      [status || 'Terkirim', tglId]
    );

    res.send('OK');
  } catch (err) {
    console.error('Webhook error:', err);
    res.status(500).send('Error: ' + err.toString());
  }
});

module.exports = router;
