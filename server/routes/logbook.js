const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');

// GET /api/logbook - get logs from the last 24 hours
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT 
        id, 
        user_name as "user", 
        note, 
        to_char(created_at AT TIME ZONE 'Asia/Makassar', 'HH24:MI "WITA"') as time
      FROM dashboard_logbook
      WHERE created_at >= NOW() - INTERVAL '24 hours'
      ORDER BY created_at ASC
    `);
    res.json(rows);
  } catch (err) {
    console.error('Error fetching logbook:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/logbook - insert new log
router.post('/', requireAuth, async (req, res) => {
  try {
    const { note } = req.body;
    if (!note) return res.status(400).json({ error: 'Note is required' });
    
    // Fallback handling in case req.user is undefined
    const userName = req.user ? req.user.username : "System User";
    const { rows } = await pool.query(
      `INSERT INTO dashboard_logbook (user_name, note) VALUES ($1, $2) RETURNING id, user_name as "user", note, to_char(created_at AT TIME ZONE 'Asia/Makassar', 'HH24:MI "WITA"') as time`,
      [userName, note]
    );

    res.json(rows[0]);
  } catch (err) {
    console.error('Error adding logbook entry:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
