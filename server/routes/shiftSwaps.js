const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const auditLog = require('../utils/auditLog');
const { handleRouteError } = require('../utils/security');
const {
  validateShiftSwapRequest,
  computeUserSummary,
  entryShiftLabel,
  hasShiftCode2Column,
} = require('../utils/scheduleHelpers');

// Label sel untuk riwayat tukar dinas: "OP" atau "OP/OS" bila ada shift ke-2.
const cellLabel = (e) => entryShiftLabel(e) || e.shift_code;

// GET /api/shift-swaps
router.get('/', requireAuth, async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';
    const baseQuery = `
      SELECT r.id, r.requester_id, r.target_id,
             TO_CHAR(r.requester_date, 'YYYY-MM-DD') AS requester_date,
             TO_CHAR(r.target_date, 'YYYY-MM-DD') AS target_date,
             r.requester_shift_code, r.target_shift_code,
             r.reason, r.status, r.peer_responded_at,
             r.admin_id, r.admin_responded_at, r.admin_note,
             r.created_at, r.updated_at,
             COALESCE(req_u.display_name, req_u.username) AS requester_name,
             COALESCE(tgt_u.display_name, tgt_u.username) AS target_name,
             COALESCE(adm_u.display_name, adm_u.username) AS admin_name
      FROM shift_swap_requests r
      JOIN admin_users req_u ON req_u.id = r.requester_id
      JOIN admin_users tgt_u ON tgt_u.id = r.target_id
      LEFT JOIN admin_users adm_u ON adm_u.id = r.admin_id
    `;

    const { rows } = isAdmin
      ? await pool.query(`${baseQuery} ORDER BY r.created_at DESC LIMIT 200`)
      : await pool.query(
          `${baseQuery} WHERE r.requester_id = $1 OR r.target_id = $1 ORDER BY r.created_at DESC LIMIT 100`,
          [req.user.id]
        );

    res.json(rows);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /api/shift-swaps/:id/logs
router.get('/:id/logs', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT l.*, COALESCE(u.display_name, u.username) AS actor_name
       FROM shift_swap_logs l
       LEFT JOIN admin_users u ON u.id = l.actor_id
       WHERE l.swap_request_id = $1
       ORDER BY l.created_at ASC`,
      [req.params.id]
    );
    res.json(rows);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// POST /api/shift-swaps
router.post('/', requireAuth, async (req, res) => {
  const { target_id, requester_date, target_date, reason } = req.body;
  const requesterId = req.user.id;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const { requesterEntry, targetEntry } = await validateShiftSwapRequest(client, {
      requesterId,
      targetId: target_id,
      requesterDate: requester_date,
      targetDate: target_date,
    });

    // Cek duplikasi pengajuan aktif yang identik
    const { rows: dup } = await client.query(
      `SELECT id FROM shift_swap_requests
       WHERE requester_id = $1 AND target_id = $2
         AND requester_date = $3 AND target_date = $4
         AND status IN ('PENDING_PEER', 'PENDING_ADMIN')`,
      [requesterId, target_id, requester_date, target_date]
    );
    if (dup.length > 0) {
      const err = new Error('Pengajuan tukar dinas untuk tanggal dan rekan tersebut sudah ada dan masih diproses.');
      err.statusCode = 400;
      throw err;
    }

    const { rows: inserted } = await client.query(
      `INSERT INTO shift_swap_requests (
         requester_id, target_id, requester_date, target_date,
         requester_shift_code, target_shift_code, reason, status
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'PENDING_PEER')
       RETURNING *`,
      [
        requesterId,
        target_id,
        requester_date,
        target_date,
        cellLabel(requesterEntry),
        cellLabel(targetEntry),
        reason || null,
      ]
    );

    await client.query(
      `INSERT INTO shift_swap_logs (swap_request_id, actor_id, action, details)
       VALUES ($1, $2, 'CREATED', $3)`,
      [
        inserted[0].id,
        requesterId,
        JSON.stringify({
          requester_date,
          target_date,
          requester_shift_code: cellLabel(requesterEntry),
          target_shift_code: cellLabel(targetEntry),
        }),
      ]
    );

    await client.query('COMMIT');
    await auditLog(req, 'shift_swaps.create', { id: inserted[0].id, target_id, requester_date, target_date });
    res.status(201).json(inserted[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    handleRouteError(res, err);
  } finally {
    client.release();
  }
});

// POST /api/shift-swaps/:id/peer-respond
router.post('/:id/peer-respond', requireAuth, async (req, res) => {
  const { action } = req.body; // 'APPROVE' | 'REJECT'
  if (!['APPROVE', 'REJECT'].includes(action)) {
    return res.status(400).json({ error: 'Aksi harus APPROVE atau REJECT' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT id, requester_id, target_id,
              TO_CHAR(requester_date, 'YYYY-MM-DD') AS requester_date,
              TO_CHAR(target_date, 'YYYY-MM-DD') AS target_date,
              status
       FROM shift_swap_requests WHERE id = $1 FOR UPDATE`,
      [req.params.id]
    );
    if (rows.length === 0) {
      const err = new Error('Pengajuan tukar dinas tidak ditemukan');
      err.statusCode = 404;
      throw err;
    }
    const swap = rows[0];
    if (Number(swap.target_id) !== Number(req.user.id)) {
      const err = new Error('Hanya rekan tujuan yang dapat merespon permintaan ini');
      err.statusCode = 403;
      throw err;
    }
    if (swap.status !== 'PENDING_PEER') {
      const err = new Error('Pengajuan ini tidak lagi menunggu persetujuan rekan');
      err.statusCode = 400;
      throw err;
    }

    if (action === 'APPROVE') {
      await validateShiftSwapRequest(client, {
        requesterId: swap.requester_id,
        targetId: swap.target_id,
        requesterDate: swap.requester_date,
        targetDate: swap.target_date,
      });
    }

    const nextStatus = action === 'APPROVE' ? 'PENDING_ADMIN' : 'REJECTED_PEER';
    const { rows: updated } = await client.query(
      `UPDATE shift_swap_requests
       SET status = $1, peer_responded_at = NOW(), updated_at = NOW()
       WHERE id = $2 RETURNING *`,
      [nextStatus, swap.id]
    );

    await client.query(
      `INSERT INTO shift_swap_logs (swap_request_id, actor_id, action, details)
       VALUES ($1, $2, $3, $4)`,
      [swap.id, req.user.id, `PEER_${action}`, JSON.stringify({ nextStatus })]
    );

    await client.query('COMMIT');
    await auditLog(req, 'shift_swaps.peer_respond', { id: swap.id, action, nextStatus });
    res.json(updated[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    handleRouteError(res, err);
  } finally {
    client.release();
  }
});

// POST /api/shift-swaps/:id/admin-respond
router.post('/:id/admin-respond', requireAuth, requireRole('superadmin', 'admin'), async (req, res) => {
  const { action, admin_note } = req.body; // 'APPROVE' | 'REJECT'
  if (!['APPROVE', 'REJECT'].includes(action)) {
    return res.status(400).json({ error: 'Aksi harus APPROVE atau REJECT' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT id, requester_id, target_id,
              TO_CHAR(requester_date, 'YYYY-MM-DD') AS requester_date,
              TO_CHAR(target_date, 'YYYY-MM-DD') AS target_date,
              status
       FROM shift_swap_requests WHERE id = $1 FOR UPDATE`,
      [req.params.id]
    );
    if (rows.length === 0) {
      const err = new Error('Pengajuan tukar dinas tidak ditemukan');
      err.statusCode = 404;
      throw err;
    }
    const swap = rows[0];
    if (swap.status !== 'PENDING_ADMIN') {
      const err = new Error('Pengajuan ini tidak berstatus menunggu persetujuan Admin');
      err.statusCode = 400;
      throw err;
    }

    if (action === 'REJECT') {
      const { rows: updated } = await client.query(
        `UPDATE shift_swap_requests
         SET status = 'REJECTED_ADMIN', admin_id = $1, admin_responded_at = NOW(), admin_note = $2, updated_at = NOW()
         WHERE id = $3 RETURNING *`,
        [req.user.id, admin_note || null, swap.id]
      );
      await client.query(
        `INSERT INTO shift_swap_logs (swap_request_id, actor_id, action, details)
         VALUES ($1, $2, 'ADMIN_REJECT', $3)`,
        [swap.id, req.user.id, JSON.stringify({ admin_note: admin_note || null })]
      );
      await client.query('COMMIT');
      await auditLog(req, 'shift_swaps.admin_reject', { id: swap.id });
      return res.json(updated[0]);
    }

    // Re-validasi ketat sebelum eksekusi pertukaran jadwal
    const {
      requesterSchedule,
      targetSchedule,
      requesterEntry,
      targetEntry,
    } = await validateShiftSwapRequest(client, {
      requesterId: swap.requester_id,
      targetId: swap.target_id,
      requesterDate: swap.requester_date,
      targetDate: swap.target_date,
    });

    // Tukar shift_code:
    // Jika tanggal sama (requesterDate === targetDate), cukup tukar kode shift kedua user pada tanggal tersebut.
    // Jika tanggal berbeda:
    //   - requester pada requesterDate menerima shift_code milik target (atau L? Dalam tukar dinas antar tanggal berbeda:
    //     requester mengambil shift target pada targetDate, dan target mengambil shift requester pada requesterDate,
    //     atau masing-masing bertukar kode shift pada tanggal masing-masing).
    //     Standar operasional tukar jaga: pada requesterDate, target masuk menggantikan requester (shift requester_shift_code),
    //     dan requester menjadi 'L' jika sebelumnya belum ada/kosong, ATAU jika tukar tanggal berbeda masing-masing bertukar sel.
    //     Implementasi paling bersih & konsisten dengan "tukar dinas pada tanggal pengaju & tanggal tujuan":
    //     - Di requesterDate: user requester -> targetEntry.shift_code (jika tanggal sama) atau jika tanggal berbeda:
    //       requester pada requesterDate menjadi 'L' dan target pada requesterDate menjadi requesterEntry.shift_code;
    //       target pada targetDate menjadi 'L' dan requester pada targetDate menjadi targetEntry.shift_code?
    //     Tunggu: bagaimana jika pada targetDate requester sudah punya shift sendiri (misal FP vs FS)?
    //     Karena itu, pertukaran langsung (swap) antara entry (requesterId, requesterDate) <-> (targetId, targetDate)
    //     menukar kode shift di kedua posisi tersebut:
    //       (requesterId, requesterDate) <- targetEntry.shift_code
    //       (targetId, targetDate) <- requesterEntry.shift_code
    //     Ini berlaku seragam baik untuk tanggal yang sama maupun berbeda, menjaga total shift tetap seimbang,
    //     dan memicu kalkulasi ulang jam/hari dinas bila durasi shift berbeda!
    // Sel ditukar utuh: shift ke-2 (bila ada) ikut pindah bersama shift utama.
    if (await hasShiftCode2Column(client)) {
      await client.query(
        `UPDATE schedule_entries SET shift_code = $1, shift_code_2 = $2, updated_at = NOW() WHERE id = $3`,
        [targetEntry.shift_code, targetEntry.shift_code_2 || null, requesterEntry.id]
      );
      await client.query(
        `UPDATE schedule_entries SET shift_code = $1, shift_code_2 = $2, updated_at = NOW() WHERE id = $3`,
        [requesterEntry.shift_code, requesterEntry.shift_code_2 || null, targetEntry.id]
      );
    } else {
      await client.query(
        `UPDATE schedule_entries SET shift_code = $1, updated_at = NOW() WHERE id = $2`,
        [targetEntry.shift_code, requesterEntry.id]
      );
      await client.query(
        `UPDATE schedule_entries SET shift_code = $1, updated_at = NOW() WHERE id = $2`,
        [requesterEntry.shift_code, targetEntry.id]
      );
    }

    // Hitung ulang ringkasan hari & jam dinas kedua pegawai
    const { rows: codes } = await client.query('SELECT * FROM shift_codes');
    const shiftCodeMap = new Map(codes.map((c) => [c.code, { ...c, duration_hours: Number(c.duration_hours) }]));

    const calcFor = async (schedId, uid) => {
      const { rows: uEntries } = await client.query(
        'SELECT * FROM schedule_entries WHERE schedule_id = $1 AND user_id = $2',
        [schedId, uid]
      );
      return computeUserSummary(uEntries, shiftCodeMap);
    };

    const requesterSummary = await calcFor(requesterSchedule.id, swap.requester_id);
    const targetSummary = await calcFor(targetSchedule.id, swap.target_id);

    const { rows: updated } = await client.query(
      `UPDATE shift_swap_requests
       SET status = 'APPROVED', admin_id = $1, admin_responded_at = NOW(), admin_note = $2, updated_at = NOW()
       WHERE id = $3 RETURNING *`,
      [req.user.id, admin_note || null, swap.id]
    );

    await client.query(
      `INSERT INTO shift_swap_logs (swap_request_id, actor_id, action, details)
       VALUES ($1, $2, 'ADMIN_APPROVE', $3)`,
      [
        swap.id,
        req.user.id,
        JSON.stringify({
          swapped: {
            requester_old: cellLabel(requesterEntry),
            requester_new: cellLabel(targetEntry),
            target_old: cellLabel(targetEntry),
            target_new: cellLabel(requesterEntry),
          },
          requesterSummary,
          targetSummary,
          admin_note: admin_note || null,
        }),
      ]
    );

    await client.query('COMMIT');
    await auditLog(req, 'shift_swaps.admin_approve', {
      id: swap.id,
      requester_id: swap.requester_id,
      target_id: swap.target_id,
    });

    res.json({
      ...updated[0],
      requesterSummary,
      targetSummary,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    handleRouteError(res, err);
  } finally {
    client.release();
  }
});

// POST /api/shift-swaps/:id/cancel
router.post('/:id/cancel', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM shift_swap_requests WHERE id = $1', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Pengajuan tidak ditemukan' });
    const swap = rows[0];
    if (Number(swap.requester_id) !== Number(req.user.id)) {
      return res.status(403).json({ error: 'Hanya pengaju yang dapat membatalkan permintaan ini' });
    }
    if (!['PENDING_PEER', 'PENDING_ADMIN'].includes(swap.status)) {
      return res.status(400).json({ error: 'Pengajuan yang sudah diproses tidak dapat dibatalkan' });
    }
    const { rows: updated } = await pool.query(
      `UPDATE shift_swap_requests SET status = 'CANCELLED', updated_at = NOW() WHERE id = $1 RETURNING *`,
      [swap.id]
    );
    await pool.query(
      `INSERT INTO shift_swap_logs (swap_request_id, actor_id, action) VALUES ($1, $2, 'CANCELLED')`,
      [swap.id, req.user.id]
    );
    res.json(updated[0]);
  } catch (err) {
    handleRouteError(res, err);
  }
});

module.exports = router;
