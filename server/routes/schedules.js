const router = require('express').Router();
const path = require('path');
const ejs = require('ejs');
const puppeteer = require('puppeteer');
const axios = require('axios');
const multer = require('multer');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const auditLog = require('../utils/auditLog');
const { handleRouteError } = require('../utils/security');
const {
  getWitaNow,
  isTimeInShiftWindow,
  formatDateStr,
  addDays,
  computeUserSummary,
  entryShiftCodes,
  entryShiftLabel,
  hasShiftCode2Column,
} = require('../utils/scheduleHelpers');

// Kolom shift ke-2 (migration 033). Sebelum migration dijalankan, dibaca sebagai NULL.
async function sc2Select(alias = '') {
  const prefix = alias ? `${alias}.` : '';
  return (await hasShiftCode2Column(pool)) ? `${prefix}shift_code_2` : 'NULL::varchar AS shift_code_2';
}

const MONTH_NAMES_ID = [
  'JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI',
  'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER',
];

async function getShiftCodesWithSops() {
  const { rows: codes } = await pool.query(
    'SELECT * FROM shift_codes ORDER BY sort_order ASC, code ASC'
  );
  const { rows: sops } = await pool.query(
    'SELECT * FROM shift_code_sops ORDER BY shift_code ASC, sort_order ASC, id ASC'
  );
  const sopMap = new Map();
  for (const s of sops) {
    if (!sopMap.has(s.shift_code)) sopMap.set(s.shift_code, []);
    sopMap.get(s.shift_code).push({ id: s.id, task: s.task, sort_order: s.sort_order });
  }
  return codes.map((c) => ({
    ...c,
    duration_hours: Number(c.duration_hours),
    sop_items: sopMap.get(c.code) || [],
  }));
}

async function buildMonthlyMatrixPayload(schedule) {
  const shiftCodes = await getShiftCodesWithSops();
  const shiftCodeMap = new Map(shiftCodes.map((c) => [c.code, c]));

  const { rows: employees } = await pool.query(
    `SELECT u.id, u.username, u.display_name, u.role, u.roles,
            COALESCE(sud.division, u.division, 'FORECAST') AS division,
            u.team_role, u.schedule_order, u.nip
     FROM admin_users u
     LEFT JOIN schedule_user_divisions sud
       ON sud.schedule_id = $1 AND sud.user_id = u.id
     WHERE u.is_active_schedule = true
       AND (u.roles && ARRAY['forecaster', 'observer', 'teknisi']::TEXT[])
     ORDER BY
       CASE COALESCE(sud.division, u.division, 'FORECAST')
         WHEN 'MANAJEMEN' THEN 1
         WHEN 'OBSERVASI' THEN 2
         WHEN 'FORECAST' THEN 3
         WHEN 'TEKNISI' THEN 4
         ELSE 5
       END,
       u.schedule_order ASC,
       COALESCE(u.display_name, u.username) ASC`,
    [schedule.id]
  );

  const { rows: entries } = await pool.query(
    `SELECT id, user_id, TO_CHAR(duty_date, 'YYYY-MM-DD') AS duty_date, shift_code, ${await sc2Select()}, notes
     FROM schedule_entries
     WHERE schedule_id = $1
     ORDER BY duty_date ASC`,
    [schedule.id]
  );

  const entriesByUser = new Map();
  for (const e of entries) {
    if (!entriesByUser.has(e.user_id)) entriesByUser.set(e.user_id, []);
    entriesByUser.get(e.user_id).push(e);
  }

  const daysInMonth = new Date(schedule.year, schedule.month, 0).getDate();

  const rows = employees.map((emp) => {
    const userEntries = entriesByUser.get(emp.id) || [];
    const summary = computeUserSummary(userEntries, shiftCodeMap);
    const cells = {};
    const cells2 = {};
    for (const e of userEntries) {
      cells[e.duty_date] = e.shift_code;
      if (e.shift_code_2) cells2[e.duty_date] = e.shift_code_2;
    }
    return {
      user_id: emp.id,
      username: emp.username,
      display_name: emp.display_name || emp.username,
      division: emp.division || 'FORECAST',
      team_role: emp.team_role || 'NONE',
      roles: emp.roles || [emp.role],
      nip: emp.nip || '',
      cells,
      cells2,
      total_days: summary.total_days,
      total_hours: summary.total_hours,
    };
  });

  return {
    schedule: {
      ...schedule,
      sign_date: schedule.sign_date ? formatDateStr(schedule.sign_date) : null,
    },
    daysInMonth,
    shiftCodes,
    rows,
  };
}

// GET /api/schedules/shift-codes
router.get('/shift-codes', requireAuth, async (req, res) => {
  try {
    const data = await getShiftCodesWithSops();
    res.json(data);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// PUT /api/schedules/shift-codes/:code/sops (Admin)
router.put('/shift-codes/:code/sops', requireAuth, requireRole('superadmin', 'admin'), async (req, res) => {
  const { code } = req.params;
  const { tasks } = req.body;
  if (!Array.isArray(tasks)) {
    return res.status(400).json({ error: 'tasks harus berupa array string' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: found } = await client.query('SELECT code FROM shift_codes WHERE code = $1', [code]);
    if (found.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Kode shift tidak ditemukan' });
    }
    await client.query('DELETE FROM shift_code_sops WHERE shift_code = $1', [code]);
    for (let i = 0; i < tasks.length; i++) {
      const taskText = String(tasks[i] || '').trim();
      if (!taskText) continue;
      await client.query(
        'INSERT INTO shift_code_sops (shift_code, task, sort_order) VALUES ($1, $2, $3)',
        [code, taskText, i + 1]
      );
    }
    await client.query('COMMIT');
    await auditLog(req, 'shift_code_sops.update', { code, count: tasks.length });
    const updated = await getShiftCodesWithSops();
    res.json(updated.find((c) => c.code === code));
  } catch (err) {
    await client.query('ROLLBACK');
    handleRouteError(res, err);
  } finally {
    client.release();
  }
});

// GET /api/schedules/monthly?month=&year= (Admin)
router.get('/monthly', requireAuth, requireRole('superadmin', 'admin'), async (req, res) => {
  try {
    const wita = getWitaNow();
    const month = parseInt(req.query.month, 10) || wita.month;
    const year = parseInt(req.query.year, 10) || wita.year;
    if (month < 1 || month > 12 || year < 2020) {
      return res.status(400).json({ error: 'Bulan atau tahun tidak valid' });
    }

    const { rows } = await pool.query(
      'SELECT * FROM monthly_schedules WHERE month = $1 AND year = $2',
      [month, year]
    );
    if (rows.length === 0) {
      const shiftCodes = await getShiftCodesWithSops();
      return res.json({ schedule: null, daysInMonth: new Date(year, month, 0).getDate(), shiftCodes, rows: [] });
    }
    const payload = await buildMonthlyMatrixPayload(rows[0]);
    res.json(payload);
  } catch (err) {
    handleRouteError(res, err);
  }
});

const TEAM_DEFAULT_SHIFT = {
  KOORBID: 'P',
  KETUA_TIM_OBS: 'O*',
  KETUA_TIM_FCT: 'F*',
};

async function applyTeamDefaultsForSchedule(client, scheduleId, year, month, overwrite = false) {
  const { rows: leaders } = await client.query(
    `SELECT id, team_role FROM admin_users
     WHERE is_active_schedule = true
       AND team_role IN ('KOORBID', 'KETUA_TIM_OBS', 'KETUA_TIM_FCT')`
  );
  if (leaders.length === 0) return 0;

  const daysInMonth = new Date(year, month, 0).getDate();
  const has2 = await hasShiftCode2Column(client);
  let affected = 0;

  for (const leader of leaders) {
    const weekdayShift = TEAM_DEFAULT_SHIFT[leader.team_role];
    if (!weekdayShift) continue;

    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(Date.UTC(year, month - 1, d));
      const dow = dt.getUTCDay();
      const shiftCode = (dow >= 1 && dow <= 5) ? weekdayShift : 'L';
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

      const conflictClause = overwrite
        ? `DO UPDATE SET shift_code = EXCLUDED.shift_code${has2 ? ', shift_code_2 = NULL' : ''}, updated_at = NOW()`
        : 'DO NOTHING';

      const res = await client.query(
        `INSERT INTO schedule_entries (schedule_id, user_id, duty_date, shift_code, updated_at)
         VALUES ($1, $2, $3, $4, NOW())
         ON CONFLICT (schedule_id, user_id, duty_date) ${conflictClause}`,
        [scheduleId, leader.id, dateStr, shiftCode]
      );
      affected += res.rowCount || 0;
    }
  }
  return affected;
}

// POST /api/schedules/monthly (Admin) - Buat/inisialisasi DRAFT bulan baru + isi default Koorbid & Ketua Tim Senin-Jumat
router.post('/monthly', requireAuth, requireRole('superadmin', 'admin'), async (req, res) => {
  try {
    const wita = getWitaNow();
    const month = parseInt(req.body.month, 10) || wita.month;
    const year = parseInt(req.body.year, 10) || wita.year;
    if (month < 1 || month > 12 || year < 2020) {
      return res.status(400).json({ error: 'Bulan atau tahun tidak valid' });
    }

    const { rows: existing } = await pool.query(
      'SELECT * FROM monthly_schedules WHERE month = $1 AND year = $2',
      [month, year]
    );
    if (existing.length > 0) {
      return res.json(await buildMonthlyMatrixPayload(existing[0]));
    }

    const client = await pool.connect();
    let createdSchedule;
    try {
      await client.query('BEGIN');
      const { rows: inserted } = await client.query(
        `INSERT INTO monthly_schedules (month, year, status, sign_date, created_by)
         VALUES ($1, $2, 'DRAFT', $3, $4)
         RETURNING *`,
        [month, year, wita.dateStr, req.user.id]
      );
      createdSchedule = inserted[0];
      await applyTeamDefaultsForSchedule(client, createdSchedule.id, year, month, false);
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
    await auditLog(req, 'monthly_schedules.create', { month, year });
    res.json(await buildMonthlyMatrixPayload(createdSchedule));
  } catch (err) {
    handleRouteError(res, err);
  }
});

// POST /api/schedules/monthly/:id/apply-team-defaults (Admin)
router.post('/monthly/:id/apply-team-defaults', requireAuth, requireRole('superadmin', 'admin'), async (req, res) => {
  const { id } = req.params;
  const overwrite = Boolean(req.body?.overwrite);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: schedRows } = await client.query('SELECT * FROM monthly_schedules WHERE id = $1', [id]);
    if (schedRows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Jadwal tidak ditemukan' });
    }
    const sched = schedRows[0];
    if (sched.status === 'ARCHIVED') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Jadwal sudah ARCHIVED (read-only).' });
    }
    const affected = await applyTeamDefaultsForSchedule(client, sched.id, sched.year, sched.month, overwrite);
    await client.query('UPDATE monthly_schedules SET updated_at = NOW() WHERE id = $1', [id]);
    await client.query('COMMIT');
    await auditLog(req, 'monthly_schedules.apply_team_defaults', { id, overwrite, affected });
    res.json({ success: true, affected });
  } catch (err) {
    await client.query('ROLLBACK');
    handleRouteError(res, err);
  } finally {
    client.release();
  }
});

// PUT /api/schedules/team-leaders (Admin) - Atur default Koorbid (P), Ketua Tim Obs (O*), Ketua Tim Fct (F*), Ketua Tim Teknisi
router.put('/team-leaders', requireAuth, requireRole('superadmin', 'admin'), async (req, res) => {
  const { koorbid_id, ketua_obs_id, ketua_fct_id, ketua_tek_id } = req.body;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE admin_users SET team_role = 'NONE'
       WHERE team_role IN ('KOORBID', 'KETUA_TIM_OBS', 'KETUA_TIM_FCT', 'KETUA_TIM_TEKNISI')`
    );
    if (koorbid_id) {
      await client.query(`UPDATE admin_users SET team_role = 'KOORBID' WHERE id = $1`, [koorbid_id]);
    }
    if (ketua_obs_id) {
      await client.query(`UPDATE admin_users SET team_role = 'KETUA_TIM_OBS' WHERE id = $1`, [ketua_obs_id]);
    }
    if (ketua_fct_id) {
      await client.query(`UPDATE admin_users SET team_role = 'KETUA_TIM_FCT' WHERE id = $1`, [ketua_fct_id]);
    }
    if (ketua_tek_id) {
      await client.query(`UPDATE admin_users SET team_role = 'KETUA_TIM_TEKNISI' WHERE id = $1`, [ketua_tek_id]);
    }
    await client.query('COMMIT');
    await auditLog(req, 'schedules.team_leaders_update', { koorbid_id, ketua_obs_id, ketua_fct_id, ketua_tek_id });
    res.json({ success: true });
  } catch (err) {
    await client.query('ROLLBACK');
    handleRouteError(res, err);
  } finally {
    client.release();
  }
});

// DELETE /api/schedules/monthly/:id (Admin) - Hanya boleh menghapus jadwal berstatus DRAFT
router.delete('/monthly/:id', requireAuth, requireRole('superadmin', 'admin'), async (req, res) => {
  const { id } = req.params;
  try {
    const { rows } = await pool.query('SELECT id, month, year, status FROM monthly_schedules WHERE id = $1', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Jadwal tidak ditemukan' });
    if (rows[0].status !== 'DRAFT') {
      return res.status(400).json({ error: 'Hanya jadwal berstatus DRAFT yang dapat dihapus.' });
    }
    await pool.query('DELETE FROM monthly_schedules WHERE id = $1', [id]);
    await auditLog(req, 'monthly_schedules.delete_draft', { id, month: rows[0].month, year: rows[0].year });
    res.json({ success: true });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// PUT /api/schedules/monthly/:id/divisions (Admin) - Simpan pembagian divisi batch untuk bulan ini
router.put('/monthly/:id/divisions', requireAuth, requireRole('superadmin', 'admin'), async (req, res) => {
  const { id } = req.params;
  const { divisions } = req.body;
  const ALLOWED = new Set(['MANAJEMEN', 'OBSERVASI', 'FORECAST', 'TEKNISI', 'LAINNYA']);
  if (!Array.isArray(divisions)) {
    return res.status(400).json({ error: 'divisions harus berupa array' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: schedRows } = await client.query('SELECT status FROM monthly_schedules WHERE id = $1', [id]);
    if (schedRows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Jadwal tidak ditemukan' });
    }
    if (schedRows[0].status === 'ARCHIVED') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Jadwal sudah ARCHIVED (read-only).' });
    }
    for (const item of divisions) {
      if (!item?.user_id || !ALLOWED.has(item.division)) continue;
      await client.query(
        `INSERT INTO schedule_user_divisions (schedule_id, user_id, division, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (schedule_id, user_id)
         DO UPDATE SET division = EXCLUDED.division, updated_at = NOW()`,
        [id, item.user_id, item.division]
      );
    }
    await client.query('UPDATE monthly_schedules SET updated_at = NOW() WHERE id = $1', [id]);
    await client.query('COMMIT');
    res.json({ success: true });
  } catch (err) {
    await client.query('ROLLBACK');
    handleRouteError(res, err);
  } finally {
    client.release();
  }
});

// PUT /api/schedules/monthly/:id/user-division (Admin) - Ubah divisi pegawai khusus untuk bulan ini
router.put('/monthly/:id/user-division', requireAuth, requireRole('superadmin', 'admin'), async (req, res) => {
  const { id } = req.params;
  const { user_id, division } = req.body;
  const ALLOWED = new Set(['MANAJEMEN', 'OBSERVASI', 'FORECAST', 'TEKNISI', 'LAINNYA']);
  if (!user_id || !ALLOWED.has(division)) {
    return res.status(400).json({ error: 'user_id atau divisi tidak valid' });
  }
  try {
    const { rows: schedRows } = await pool.query('SELECT status FROM monthly_schedules WHERE id = $1', [id]);
    if (schedRows.length === 0) return res.status(404).json({ error: 'Jadwal tidak ditemukan' });
    if (schedRows[0].status === 'ARCHIVED') {
      return res.status(400).json({ error: 'Jadwal sudah ARCHIVED (read-only).' });
    }
    await pool.query(
      `INSERT INTO schedule_user_divisions (schedule_id, user_id, division, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (schedule_id, user_id)
       DO UPDATE SET division = EXCLUDED.division, updated_at = NOW()`,
      [id, user_id, division]
    );
    await pool.query('UPDATE monthly_schedules SET updated_at = NOW() WHERE id = $1', [id]);
    res.json({ success: true });
  } catch (err) {
    handleRouteError(res, err);
  }
});

async function getShiftCodeRow(db, code) {
  const { rows } = await db.query(
    'SELECT code, counts_as_workday FROM shift_codes WHERE UPPER(code) = UPPER($1)',
    [String(code || '').trim()]
  );
  return rows[0] || null;
}

// Ekspresi SQL untuk shift_code_2 saat shift utama diganti: dikosongkan bila shift utama
// bukan shift dinas, atau sama dengan shift ke-2.
function sc2OnPrimaryChange(primaryIsWorkday) {
  return primaryIsWorkday
    ? 'CASE WHEN schedule_entries.shift_code_2 = EXCLUDED.shift_code THEN NULL ELSE schedule_entries.shift_code_2 END'
    : 'NULL';
}

// PUT /api/schedules/monthly/:id/cell (Admin)
// Body { user_id, duty_date, shift_code, notes } mengganti shift utama (kosong = hapus sel).
// Body { user_id, duty_date, shift_code_2 } hanya mengganti shift ke-2 (null = hapus).
router.put('/monthly/:id/cell', requireAuth, requireRole('superadmin', 'admin'), async (req, res) => {
  const { id } = req.params;
  const { user_id, duty_date, shift_code, notes } = req.body;
  try {
    const { rows: schedRows } = await pool.query('SELECT * FROM monthly_schedules WHERE id = $1', [id]);
    if (schedRows.length === 0) return res.status(404).json({ error: 'Jadwal bulanan tidak ditemukan' });
    if (schedRows[0].status === 'ARCHIVED') {
      return res.status(400).json({ error: 'Jadwal sudah berstatus ARCHIVED dan terkunci (read-only).' });
    }
    const has2 = await hasShiftCode2Column(pool);

    if (Object.prototype.hasOwnProperty.call(req.body, 'shift_code_2')) {
      if (!has2) {
        return res.status(400).json({ error: 'Shift ke-2 belum tersedia: migration 033 belum dijalankan.' });
      }
      const { rows: existing } = await pool.query(
        `SELECT se.shift_code, sc.counts_as_workday
         FROM schedule_entries se JOIN shift_codes sc ON sc.code = se.shift_code
         WHERE se.schedule_id = $1 AND se.user_id = $2 AND se.duty_date = $3`,
        [id, user_id, duty_date]
      );
      const raw2 = req.body.shift_code_2;
      let code2 = null;
      if (raw2) {
        if (existing.length === 0) {
          return res.status(400).json({ error: 'Isi shift utama terlebih dahulu sebelum menambah shift ke-2.' });
        }
        if (!existing[0].counts_as_workday) {
          return res.status(400).json({ error: `Shift ke-2 tidak dapat ditambahkan pada status ${existing[0].shift_code}.` });
        }
        const sc2 = await getShiftCodeRow(pool, raw2);
        if (!sc2) return res.status(400).json({ error: `Kode shift ${raw2} tidak dikenal.` });
        if (!sc2.counts_as_workday) {
          return res.status(400).json({ error: `Kode ${sc2.code} bukan shift dinas dan tidak dapat menjadi shift ke-2.` });
        }
        if (sc2.code === existing[0].shift_code) {
          return res.status(400).json({ error: 'Shift ke-2 tidak boleh sama dengan shift utama.' });
        }
        code2 = sc2.code;
      }
      if (existing.length > 0) {
        await pool.query(
          `UPDATE schedule_entries SET shift_code_2 = $4, updated_at = NOW()
           WHERE schedule_id = $1 AND user_id = $2 AND duty_date = $3`,
          [id, user_id, duty_date, code2]
        );
      }
    } else if (!shift_code) {
      await pool.query(
        'DELETE FROM schedule_entries WHERE schedule_id = $1 AND user_id = $2 AND duty_date = $3',
        [id, user_id, duty_date]
      );
    } else {
      const sc = await getShiftCodeRow(pool, shift_code);
      const sc2Clause = has2 ? `, shift_code_2 = ${sc2OnPrimaryChange(!!sc?.counts_as_workday)}` : '';
      await pool.query(
        `INSERT INTO schedule_entries (schedule_id, user_id, duty_date, shift_code, notes, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (schedule_id, user_id, duty_date)
         DO UPDATE SET shift_code = EXCLUDED.shift_code, notes = EXCLUDED.notes${sc2Clause}, updated_at = NOW()`,
        [id, user_id, duty_date, shift_code, notes || null]
      );
    }
    await pool.query('UPDATE monthly_schedules SET updated_at = NOW() WHERE id = $1', [id]);
    res.json({ success: true });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// PUT /api/schedules/monthly/:id/range (Admin) - Pengisian cepat rentang tanggal (Cuti/DL/TB/Posmet/dll)
router.put('/monthly/:id/range', requireAuth, requireRole('superadmin', 'admin'), async (req, res) => {
  const { id } = req.params;
  const { user_id, start_date, end_date, shift_code } = req.body;
  try {
    const { rows: schedRows } = await pool.query('SELECT * FROM monthly_schedules WHERE id = $1', [id]);
    if (schedRows.length === 0) return res.status(404).json({ error: 'Jadwal bulanan tidak ditemukan' });
    if (schedRows[0].status === 'ARCHIVED') {
      return res.status(400).json({ error: 'Jadwal sudah berstatus ARCHIVED dan terkunci (read-only).' });
    }
    if (!user_id || !start_date || !end_date || !shift_code) {
      return res.status(400).json({ error: 'user_id, start_date, end_date, dan shift_code wajib diisi' });
    }
    if (end_date < start_date) {
      return res.status(400).json({ error: 'Tanggal akhir tidak boleh lebih kecil dari tanggal awal' });
    }

    const has2 = await hasShiftCode2Column(pool);
    const rangeSc = await getShiftCodeRow(pool, shift_code);
    const sc2Clause = has2 ? `, shift_code_2 = ${sc2OnPrimaryChange(!!rangeSc?.counts_as_workday)}` : '';

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      let cur = start_date;
      let count = 0;
      while (cur <= end_date && count < 32) {
        await client.query(
          `INSERT INTO schedule_entries (schedule_id, user_id, duty_date, shift_code, updated_at)
           VALUES ($1, $2, $3, $4, NOW())
           ON CONFLICT (schedule_id, user_id, duty_date)
           DO UPDATE SET shift_code = EXCLUDED.shift_code${sc2Clause}, updated_at = NOW()`,
          [id, user_id, cur, shift_code]
        );
        cur = addDays(cur, 1);
        count++;
      }
      await client.query('UPDATE monthly_schedules SET updated_at = NOW() WHERE id = $1', [id]);
      await client.query('COMMIT');
      await auditLog(req, 'monthly_schedules.range_update', { id, user_id, start_date, end_date, shift_code });
      res.json({ success: true, updated_days: count });
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  } catch (err) {
    handleRouteError(res, err);
  }
});

// PATCH /api/schedules/monthly/:id/metadata (Admin)
router.patch('/monthly/:id/metadata', requireAuth, requireRole('superadmin', 'admin'), async (req, res) => {
  const { id } = req.params;
  const { head_name, head_nip, korbid_name, korbid_nip, sign_date } = req.body;
  try {
    const { rows: schedRows } = await pool.query('SELECT * FROM monthly_schedules WHERE id = $1', [id]);
    if (schedRows.length === 0) return res.status(404).json({ error: 'Jadwal tidak ditemukan' });
    if (schedRows[0].status === 'ARCHIVED') {
      return res.status(400).json({ error: 'Jadwal sudah berstatus ARCHIVED dan terkunci (read-only).' });
    }
    const { rows } = await pool.query(
      `UPDATE monthly_schedules
       SET head_name = COALESCE($1, head_name),
           head_nip = COALESCE($2, head_nip),
           korbid_name = COALESCE($3, korbid_name),
           korbid_nip = COALESCE($4, korbid_nip),
           sign_date = COALESCE($5, sign_date),
           updated_at = NOW()
       WHERE id = $6 RETURNING *`,
      [head_name, head_nip, korbid_name, korbid_nip, sign_date || null, id]
    );
    res.json(rows[0]);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// POST /api/schedules/monthly/:id/publish (Admin)
router.post('/monthly/:id/publish', requireAuth, requireRole('superadmin', 'admin'), async (req, res) => {
  const { id } = req.params;
  try {
    const { rows: schedRows } = await pool.query('SELECT * FROM monthly_schedules WHERE id = $1', [id]);
    if (schedRows.length === 0) return res.status(404).json({ error: 'Jadwal tidak ditemukan' });
    if (schedRows[0].status === 'ARCHIVED') {
      return res.status(400).json({ error: 'Jadwal yang sudah diarsipkan tidak dapat dipublikasikan ulang.' });
    }
    const { rows } = await pool.query(
      `UPDATE monthly_schedules
       SET status = 'PUBLISHED', published_at = COALESCE(published_at, NOW()), updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [id]
    );
    await auditLog(req, 'monthly_schedules.publish', { id, month: rows[0].month, year: rows[0].year });
    res.json(rows[0]);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// POST /api/schedules/monthly/:id/archive (Admin)
router.post('/monthly/:id/archive', requireAuth, requireRole('superadmin', 'admin'), async (req, res) => {
  const { id } = req.params;
  try {
    const { rows: schedRows } = await pool.query('SELECT * FROM monthly_schedules WHERE id = $1', [id]);
    if (schedRows.length === 0) return res.status(404).json({ error: 'Jadwal tidak ditemukan' });
    const sched = schedRows[0];

    const wita = getWitaNow();
    const lastDayOfMonth = new Date(sched.year, sched.month, 0).getDate();
    const isCurrentOrFutureNotEnded =
      sched.year > wita.year ||
      (sched.year === wita.year && sched.month > wita.month) ||
      (sched.year === wita.year && sched.month === wita.month && wita.day < lastDayOfMonth);

    if (isCurrentOrFutureNotEnded) {
      return res.status(400).json({
        error: 'Jadwal bulan berjalan masih dapat diedit hingga akhir bulan dan baru dapat diarsipkan setelah bulan berakhir.',
      });
    }

    const { rows } = await pool.query(
      `UPDATE monthly_schedules
       SET status = 'ARCHIVED', archived_at = NOW(), updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [id]
    );
    await auditLog(req, 'monthly_schedules.archive', { id, month: sched.month, year: sched.year });
    res.json(rows[0]);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /api/schedules/archives
router.get('/archives', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, month, year, status, published_at, archived_at, head_name, korbid_name,
              TO_CHAR(sign_date, 'YYYY-MM-DD') AS sign_date, updated_at
       FROM monthly_schedules
       ORDER BY year DESC, month DESC`
    );
    res.json(rows);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /api/schedules/monthly/:id/pdf
router.get('/monthly/:id/pdf', requireAuth, async (req, res) => {
  const { id } = req.params;
  let browser;
  try {
    const { rows: schedRows } = await pool.query('SELECT * FROM monthly_schedules WHERE id = $1', [id]);
    if (schedRows.length === 0) return res.status(404).json({ error: 'Jadwal tidak ditemukan' });

    const matrix = await buildMonthlyMatrixPayload(schedRows[0]);
    const monthName = MONTH_NAMES_ID[matrix.schedule.month - 1] || '';

    const groups = [
      { key: 'MANAJEMEN', label: '' },
      { key: 'OBSERVASI', label: 'OBSERVASI' },
      { key: 'FORECAST', label: 'FORECAST' },
      { key: 'TEKNISI', label: 'TEKNISI' },
      { key: 'LAINNYA', label: 'LAINNYA' },
    ].map((g) => ({
      ...g,
      rows: matrix.rows.filter((r) => r.division === g.key),
    })).filter((g) => g.rows.length > 0);

    const dayHeaders = [];
    for (let d = 1; d <= matrix.daysInMonth; d++) {
      const dt = new Date(Date.UTC(matrix.schedule.year, matrix.schedule.month - 1, d));
      const dow = dt.getUTCDay();
      dayHeaders.push({
        day: d,
        dateStr: `${matrix.schedule.year}-${String(matrix.schedule.month).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        isWeekend: dow === 0 || dow === 6,
      });
    }

    const templatePath = path.join(__dirname, '..', 'templates', 'jadwal-dinas.ejs');
    const html = await ejs.renderFile(templatePath, {
      schedule: matrix.schedule,
      monthName,
      daysInMonth: matrix.daysInMonth,
      dayHeaders,
      groups,
      shiftCodes: matrix.shiftCodes,
      shiftCodeMap: Object.fromEntries(matrix.shiftCodes.map((c) => [c.code, c])),
    });

    browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });
    // Puppeteer >= 22 mengembalikan Uint8Array; res.send() akan mengirimnya sebagai JSON (PDF rusak) bila tidak dijadikan Buffer.
      const pdfBuffer = Buffer.from(await page.pdf({
      format: 'A4',
      landscape: true,
      printBackground: true,
      margin: { top: '8mm', right: '8mm', bottom: '8mm', left: '8mm' },
    }));

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="JADWAL_DINAS_${monthName}_${matrix.schedule.year}.pdf"`
    );
    res.send(pdfBuffer);
  } catch (err) {
    handleRouteError(res, err);
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
});

// GET /api/schedules/my?month=&year=
router.get('/my', requireAuth, async (req, res) => {
  try {
    const wita = getWitaNow();
    const month = parseInt(req.query.month, 10) || wita.month;
    const year = parseInt(req.query.year, 10) || wita.year;

    const shiftCodes = await getShiftCodesWithSops();
    const shiftCodeMap = new Map(shiftCodes.map((c) => [c.code, c]));

    const { rows: schedRows } = await pool.query(
      'SELECT * FROM monthly_schedules WHERE month = $1 AND year = $2',
      [month, year]
    );

    if (schedRows.length === 0 || schedRows[0].status === 'DRAFT') {
      return res.json({
        schedule: schedRows[0] ? { id: schedRows[0].id, month, year, status: schedRows[0].status } : null,
        myEntries: [],
        mySummary: { total_days: 0, total_hours: 0 },
        peers: [],
        peerEntries: [],
        shiftCodes,
        witaToday: wita.dateStr,
      });
    }

    const sched = schedRows[0];
    const { rows: myEntries } = await pool.query(
      `SELECT TO_CHAR(duty_date, 'YYYY-MM-DD') AS duty_date, shift_code, ${await sc2Select()}, notes
       FROM schedule_entries
       WHERE schedule_id = $1 AND user_id = $2
       ORDER BY duty_date ASC`,
      [sched.id, req.user.id]
    );

    const mySummary = computeUserSummary(myEntries, shiftCodeMap);

    const { rows: peers } = await pool.query(
      `SELECT id, username, display_name, division
       FROM admin_users
       WHERE (roles && ARRAY['forecaster', 'observer', 'teknisi']::TEXT[])
         AND is_active_schedule = true
         AND id != $1
       ORDER BY schedule_order ASC, COALESCE(display_name, username) ASC`,
      [req.user.id]
    );

    const { rows: peerEntries } = await pool.query(
      `SELECT user_id, TO_CHAR(duty_date, 'YYYY-MM-DD') AS duty_date, shift_code, ${await sc2Select()}
       FROM schedule_entries
       WHERE schedule_id = $1 AND user_id != $2
       ORDER BY duty_date ASC`,
      [sched.id, req.user.id]
    );

    res.json({
      schedule: {
        id: sched.id,
        month: sched.month,
        year: sched.year,
        status: sched.status,
        published_at: sched.published_at,
        archived_at: sched.archived_at,
      },
      myEntries,
      mySummary,
      peers,
      peerEntries,
      shiftCodes,
      witaToday: wita.dateStr,
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /api/schedules/my/today-sop
router.get('/my/today-sop', requireAuth, async (req, res) => {
  try {
    const wita = getWitaNow();
    const yesterdayStr = addDays(wita.dateStr, -1);
    const shiftCodes = await getShiftCodesWithSops();
    const shiftCodeMap = new Map(shiftCodes.map((c) => [c.code, c]));

    const { rows: entries } = await pool.query(
      `SELECT TO_CHAR(se.duty_date, 'YYYY-MM-DD') AS duty_date, se.shift_code, ${await sc2Select('se')}, ms.status AS schedule_status
       FROM schedule_entries se
       JOIN monthly_schedules ms ON ms.id = se.schedule_id
       WHERE se.user_id = $1
         AND ms.status IN ('PUBLISHED', 'ARCHIVED')
         AND se.duty_date >= $2
       ORDER BY se.duty_date ASC
       LIMIT 10`,
      [req.user.id, yesterdayStr]
    );

    const withLabel = (e) => (e ? { ...e, shift_label: entryShiftLabel(e, shiftCodeMap) } : null);
    const yesterdayEntry = withLabel(entries.find((e) => e.duty_date === yesterdayStr));
    const todayEntry = withLabel(entries.find((e) => e.duty_date === wita.dateStr));
    const inWindow = (code) => {
      const sc = shiftCodeMap.get(code);
      return !!sc && isTimeInShiftWindow(sc.start_time, sc.end_time, wita.timeMinutes);
    };

    // Shift aktif: bila sel punya 2 shift (mis. OP/OS), pilih yang sedang berlangsung.
    let activeEntry = todayEntry;
    let activeCode = null;
    if (todayEntry) {
      const codes = entryShiftCodes(todayEntry, shiftCodeMap);
      activeCode = codes.find(inWindow) || codes[0];
    }
    // Jika dini hari (00:00-07:29) dan kemarin punya shift malam yang masih berlangsung
    if (wita.timeMinutes < 7 * 60 + 30 && yesterdayEntry) {
      const yCode = entryShiftCodes(yesterdayEntry, shiftCodeMap).find(inWindow);
      if (yCode) {
        activeEntry = yesterdayEntry;
        activeCode = yCode;
      }
    }
    if (activeEntry) activeEntry = { ...activeEntry, active_code: activeCode };

    const nextEntry = withLabel(entries.find((e) => e.duty_date > wita.dateStr));
    const activeShift = activeCode ? shiftCodeMap.get(activeCode) || null : null;
    const nextShift = nextEntry ? shiftCodeMap.get(entryShiftCodes(nextEntry, shiftCodeMap)[0]) || null : null;

    res.json({
      witaToday: wita.dateStr,
      witaTime: `${String(wita.hour).padStart(2, '0')}:${String(wita.minute).padStart(2, '0')}`,
      hasPublishedSchedule: entries.length > 0,
      todayEntry,
      activeEntry,
      activeShift,
      nextEntry,
      nextShift,
      sopItems: activeShift ? activeShift.sop_items : [],
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

const uploadScheduleOcr = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (allowed.includes(file.mimetype)) return cb(null, true);
    cb(new Error('Format gambar harus PNG, JPG, atau WEBP'));
  },
});

// POST /api/schedules/monthly/:id/ocr-parse (Admin) - Ekstrak matriks jadwal dari gambar via Gemini Vision
router.post(
  '/monthly/:id/ocr-parse',
  requireAuth,
  requireRole('superadmin', 'admin'),
  uploadScheduleOcr.single('image'),
  async (req, res) => {
    const { id } = req.params;
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'File gambar jadwal wajib diunggah.' });
      }
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ error: 'GEMINI_API_KEY belum dikonfigurasi di server. Gunakan tab Input dari Sheet sebagai alternatif.' });
      }

      const { rows: schedRows } = await pool.query('SELECT * FROM monthly_schedules WHERE id = $1', [id]);
      if (schedRows.length === 0) return res.status(404).json({ error: 'Jadwal bulanan tidak ditemukan' });
      if (schedRows[0].status === 'ARCHIVED') {
        return res.status(400).json({ error: 'Jadwal sudah berstatus ARCHIVED dan terkunci.' });
      }

      const schedule = schedRows[0];
      const daysInMonth = new Date(schedule.year, schedule.month, 0).getDate();
      const shiftCodes = await getShiftCodesWithSops();
      const validCodesList = shiftCodes.map((c) => c.code);

      const { rows: employees } = await pool.query(
        `SELECT u.display_name, u.username
         FROM admin_users u
         WHERE u.is_active_schedule = true
           AND (u.roles && ARRAY['forecaster', 'observer', 'teknisi']::TEXT[])
         ORDER BY u.schedule_order ASC, COALESCE(u.display_name, u.username) ASC`
      );
      const empNames = employees.map((e) => e.display_name || e.username).filter(Boolean);

      const promptText = `Anda adalah asisten ekstraksi data tabel jadwal dinas BMKG yang sangat teliti.
Ekstrak tabel jadwal dinas bulanan dari gambar ini untuk bulan ${MONTH_NAMES_ID[schedule.month - 1]} ${schedule.year} (${daysInMonth} hari).

Daftar kode shift yang valid di sistem: ${validCodesList.join(', ')}
Daftar nama pegawai yang mungkin ada di tabel: ${empNames.join(', ')}

Aturan ekstraksi:
1. Baca setiap baris pegawai yang memiliki jadwal harian (tanggal 1 sampai ${daysInMonth}). Abaikan baris header, baris jumlah/total, atau baris tanda tangan.
2. Untuk setiap baris pegawai, kembalikan "name" (nama persis seperti di gambar, atau cocokkan dengan daftar pegawai jika jelas) dan "cells" berupa objek map dari nomor tanggal ("1" sampai "${daysInMonth}") ke kode shift (misal: "P", "S", "M", "P*", "S*", "O", "O*", "F", "F*", "L", "CUTI", "DL", "TB", dll).
3. Jika sebuah sel kosong, tanda strip "-", atau tidak terbaca jelas, jangan masukkan atau isi string kosong "".
4. Kembalikan HANYA JSON valid tanpa markdown/penjelasan lain dengan format persis:
{"rows":[{"name":"Nama Pegawai","cells":{"1":"P","2":"S"}}]}`;

      const apiUrl = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
      const response = await axios.post(
        apiUrl,
        {
          contents: [
            {
              parts: [
                { text: promptText },
                {
                  inline_data: {
                    data: req.file.buffer.toString('base64'),
                    mime_type: req.file.mimetype,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          timeout: 90000,
        }
      );

      const rawText = response.data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      let parsed;
      try {
        parsed = JSON.parse(cleaned);
      } catch (e) {
        return res.status(422).json({ error: 'Hasil OCR tidak dapat di-parse menjadi tabel jadwal. Coba gambar yang lebih jelas/crop bagian tabel saja.' });
      }

      const rows = Array.isArray(parsed?.rows) ? parsed.rows : [];
      res.json({ rows, daysInMonth });
    } catch (err) {
      const errorMsg = err.response?.data?.error?.message || err.message;
      console.error('❌ Schedule OCR failed:', errorMsg);
      res.status(500).json({ error: `OCR Gagal: ${errorMsg}` });
    }
  }
);

// PUT /api/schedules/monthly/:id/bulk-import (Admin) - Terapkan hasil Sheet/OCR ke matriks jadwal
router.put('/monthly/:id/bulk-import', requireAuth, requireRole('superadmin', 'admin'), async (req, res) => {
  const { id } = req.params;
  const { rows, mode = 'overwrite' } = req.body || {};
  try {
    const { rows: schedRows } = await pool.query('SELECT * FROM monthly_schedules WHERE id = $1', [id]);
    if (schedRows.length === 0) return res.status(404).json({ error: 'Jadwal bulanan tidak ditemukan' });
    if (schedRows[0].status === 'ARCHIVED') {
      return res.status(400).json({ error: 'Jadwal sudah berstatus ARCHIVED dan terkunci (read-only).' });
    }
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'Data baris jadwal yang akan diimpor kosong.' });
    }

    const schedule = schedRows[0];
    const daysInMonth = new Date(schedule.year, schedule.month, 0).getDate();
    const ymPrefix = `${schedule.year}-${String(schedule.month).padStart(2, '0')}`;

    const { rows: validCodes } = await pool.query('SELECT code, counts_as_workday FROM shift_codes');
    const validCodeMap = new Map(validCodes.map((c) => [c.code.toUpperCase(), c.code]));
    const workdayCodes = new Set(validCodes.filter((c) => c.counts_as_workday).map((c) => c.code));
    const has2 = await hasShiftCode2Column(pool);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      let existingSet = new Set();
      if (mode === 'fill_empty') {
        const { rows: existingRows } = await client.query(
          `SELECT user_id, TO_CHAR(duty_date, 'YYYY-MM-DD') AS duty_date
           FROM schedule_entries
           WHERE schedule_id = $1`,
          [id]
        );
        existingSet = new Set(existingRows.map((r) => `${r.user_id}|${r.duty_date}`));
      }

      let updatedCount = 0;
      let skippedCount = 0;
      let doubleCount = 0;

      for (const row of rows) {
        const userId = Number(row.user_id);
        if (!userId || !row.cells || typeof row.cells !== 'object') continue;

        for (const [dayKey, rawCell] of Object.entries(row.cells)) {
          const dayNum = Number(dayKey);
          if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > daysInMonth) continue;

          // Sel: string kode (format lama) atau { code, code2 } (shift ke-2 opsional)
          const rawCode = rawCell && typeof rawCell === 'object' ? rawCell.code : rawCell;
          const rawCode2 = rawCell && typeof rawCell === 'object' ? rawCell.code2 : null;
          const trimmed = String(rawCode || '').trim();
          if (!trimmed) continue;

          const canonicalCode = validCodeMap.get(trimmed.toUpperCase());
          if (!canonicalCode) {
            skippedCount++;
            continue;
          }
          let code2 = null;
          if (rawCode2) {
            const c2 = validCodeMap.get(String(rawCode2).trim().toUpperCase());
            const valid2 = has2 && c2 && c2 !== canonicalCode
              && workdayCodes.has(c2) && workdayCodes.has(canonicalCode);
            if (!valid2) {
              skippedCount++;
              continue;
            }
            code2 = c2;
          }

          const dutyDate = `${ymPrefix}-${String(dayNum).padStart(2, '0')}`;
          if (mode === 'fill_empty' && existingSet.has(`${userId}|${dutyDate}`)) {
            skippedCount++;
            continue;
          }

          if (has2) {
            await client.query(
              `INSERT INTO schedule_entries (schedule_id, user_id, duty_date, shift_code, shift_code_2, updated_at)
               VALUES ($1, $2, $3, $4, $5, NOW())
               ON CONFLICT (schedule_id, user_id, duty_date)
               DO UPDATE SET shift_code = EXCLUDED.shift_code, shift_code_2 = EXCLUDED.shift_code_2, updated_at = NOW()`,
              [id, userId, dutyDate, canonicalCode, code2]
            );
          } else {
            await client.query(
              `INSERT INTO schedule_entries (schedule_id, user_id, duty_date, shift_code, updated_at)
               VALUES ($1, $2, $3, $4, NOW())
               ON CONFLICT (schedule_id, user_id, duty_date)
               DO UPDATE SET shift_code = EXCLUDED.shift_code, updated_at = NOW()`,
              [id, userId, dutyDate, canonicalCode]
            );
          }
          updatedCount++;
          if (code2) doubleCount++;
        }
      }

      await client.query('UPDATE monthly_schedules SET updated_at = NOW() WHERE id = $1', [id]);
      await client.query('COMMIT');
      await auditLog(req, 'monthly_schedules.bulk_import', { id, mode, updatedCount, skippedCount, doubleCount });
      res.json({ success: true, updatedCount, skippedCount, doubleCount });
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  } catch (err) {
    handleRouteError(res, err);
  }
});

module.exports = router;
