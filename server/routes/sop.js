const router = require('express').Router();
const jwt = require('jsonwebtoken');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const auditLog = require('../utils/auditLog');
const { getWitaNow, isTimeInShiftWindow, addDays, hasShiftCode2Column } = require('../utils/scheduleHelpers');

// GET /api/sop - returns account-scoped SOP from published schedule if available, else fallback to config_sop
router.get('/', async (req, res) => {
  try {
    const wita = getWitaNow();

    // Optional auth: if user is logged in, check their published schedule for today's shift
    const token = req.cookies?.token;
    if (token && process.env.JWT_SECRET) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const yesterdayStr = addDays(wita.dateStr, -1);
        const has2 = await hasShiftCode2Column(pool);
        // Shift ke-2 (migration 033) ikut dibaca bila kolomnya sudah ada.
        const sc2Cols = has2
          ? `, se.shift_code_2, sc2.name AS shift_name_2, sc2.start_time AS start_time_2, sc2.end_time AS end_time_2,
                  sc2.color_hex AS color_hex_2, sc2.text_color_hex AS text_color_hex_2`
          : '';
        const sc2Join = has2 ? 'LEFT JOIN shift_codes sc2 ON sc2.code = se.shift_code_2' : '';
        const { rows: entries } = await pool.query(
          `SELECT TO_CHAR(se.duty_date, 'YYYY-MM-DD') AS duty_date, se.shift_code,
                  sc.name AS shift_name, sc.start_time, sc.end_time, sc.color_hex, sc.text_color_hex${sc2Cols}
           FROM schedule_entries se
           JOIN monthly_schedules ms ON ms.id = se.schedule_id
           JOIN shift_codes sc ON sc.code = se.shift_code
           ${sc2Join}
           WHERE se.user_id = $1
             AND ms.status IN ('PUBLISHED', 'ARCHIVED')
             AND se.duty_date IN ($2, $3)
           ORDER BY se.duty_date DESC`,
          [decoded.id, wita.dateStr, yesterdayStr]
        );

        // Satu sel bisa berisi 2 shift (mis. OP/OS): pecah menjadi kandidat per shift.
        const shiftsOf = (e) => {
          if (!e) return [];
          const list = [{
            duty_date: e.duty_date, shift_code: e.shift_code, shift_name: e.shift_name,
            start_time: e.start_time, end_time: e.end_time, color_hex: e.color_hex, text_color_hex: e.text_color_hex,
          }];
          if (e.shift_code_2) {
            list.push({
              duty_date: e.duty_date, shift_code: e.shift_code_2, shift_name: e.shift_name_2,
              start_time: e.start_time_2, end_time: e.end_time_2, color_hex: e.color_hex_2, text_color_hex: e.text_color_hex_2,
            });
          }
          return list;
        };
        const inWindow = (x) => isTimeInShiftWindow(x.start_time, x.end_time, wita.timeMinutes);

        const todayShifts = shiftsOf(entries.find((e) => e.duty_date === wita.dateStr));
        let activeEntry = todayShifts.find(inWindow) || todayShifts[0] || null;
        if (wita.timeMinutes < 7 * 60 + 30) {
          const yShift = shiftsOf(entries.find((e) => e.duty_date === yesterdayStr)).find(inWindow);
          if (yShift) {
            activeEntry = yShift;
          }
        }

        if (activeEntry) {
          const { rows: sopRows } = await pool.query(
            'SELECT task FROM shift_code_sops WHERE shift_code = $1 ORDER BY sort_order ASC, id ASC',
            [activeEntry.shift_code]
          );
          if (sopRows.length > 0) {
            return res.json({
              shift: activeEntry.shift_code,
              shiftName: activeEntry.shift_name,
              colorHex: activeEntry.color_hex,
              textColorHex: activeEntry.text_color_hex,
              source: 'schedule',
              tasks: sopRows.map((r) => r.task),
            });
          }
        }
      } catch {
        // Ignore invalid/expired token for optional personalization and fall back
      }
    }

    // Fallback: Determine current shift based on WITA (GMT+8)
    const witaHour = wita.hour;
    let currentShift = 'Malam';
    if (witaHour >= 7 && witaHour < 13) currentShift = 'Pagi';
    else if (witaHour >= 13 && witaHour < 19) currentShift = 'Siang';

    const { rows } = await pool.query(
      'SELECT task FROM config_sop WHERE shift = $1 ORDER BY id',
      [currentShift]
    );

    res.json({
      shift: currentShift,
      source: 'config_sop',
      tasks: rows.map(r => r.task)
    });
  } catch (err) {
    console.error('Error fetching SOP:', err);
    res.status(500).json({ error: err.message });
  }
});

// ---- ADMIN ROUTES ----

// GET /api/sop/all - Get all SOPs for Admin
router.get('/all', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT id, shift, task FROM config_sop ORDER BY shift, id');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/sop (Create)
router.post('/', requireAuth, async (req, res) => {
  const { shift, task } = req.body;
  try {
    const { rows } = await pool.query(
      'INSERT INTO config_sop (shift, task) VALUES ($1, $2) RETURNING *',
      [shift, task]
    );
    await auditLog(req, 'sop.create', { id: rows[0].id, shift, task });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/sop/:id (Update)
router.put('/:id', requireAuth, async (req, res) => {
  const { shift, task } = req.body;
  try {
    const { rows } = await pool.query(
      'UPDATE config_sop SET shift = $1, task = $2 WHERE id = $3 RETURNING *',
      [shift, task, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Data not found' });
    await auditLog(req, 'sop.update', { id: req.params.id, shift, task });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/sop/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM config_sop WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Data not found' });
    await auditLog(req, 'sop.delete', { id: req.params.id });
    res.json({ message: 'Deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
