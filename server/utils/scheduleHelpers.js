const PROTECTED_LEAVE_CODES = new Set(['CUTI', 'DL', 'TB', 'POSMET']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Mengambil waktu saat ini dalam zona waktu WITA (Asia/Makassar, UTC+8).
 */
function getWitaNow(referenceDate = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(referenceDate).map((p) => [p.type, p.value])
  );
  const year = parseInt(parts.year, 10);
  const month = parseInt(parts.month, 10);
  const day = parseInt(parts.day, 10);
  const hour = parseInt(parts.hour === '24' ? '0' : parts.hour, 10);
  const minute = parseInt(parts.minute, 10);
  return {
    dateStr: `${parts.year}-${parts.month}-${parts.day}`,
    year,
    month,
    day,
    hour,
    minute,
    timeMinutes: hour * 60 + minute,
  };
}

function parseTimeToMinutes(timeStr) {
  if (!timeStr) return null;
  const [h, m] = String(timeStr).split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function isTimeInShiftWindow(startTime, endTime, timeMinutes) {
  const start = parseTimeToMinutes(startTime);
  const end = parseTimeToMinutes(endTime);
  if (start === null || end === null) return false;
  if (start <= end) {
    return timeMinutes >= start && timeMinutes < end;
  }
  // Shift lintas tengah malam (mis. 19:30 - 01:30)
  return timeMinutes >= start || timeMinutes < end;
}

function formatDateStr(dateObj) {
  if (!dateObj) return null;
  if (typeof dateObj === 'string') return dateObj.slice(0, 10);
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

/**
 * Menghitung ringkasan jumlah hari dinas dan jumlah jam dinas per user.
 * Sel dengan shift ke-2 (shift_code_2) dihitung 1 hari dinas, jamnya dijumlahkan.
 */
function computeUserSummary(entries, shiftCodeMap) {
  let totalDays = 0;
  let totalHours = 0;
  for (const entry of entries) {
    const sc = shiftCodeMap.get(entry.shift_code);
    const sc2 = entry.shift_code_2 ? shiftCodeMap.get(entry.shift_code_2) : null;
    if (!sc && !sc2) continue;
    if ((sc && sc.counts_as_workday) || (sc2 && sc2.counts_as_workday)) {
      totalDays += 1;
    }
    totalHours += Number(sc?.duration_hours || 0) + Number(sc2?.duration_hours || 0);
  }
  return {
    total_days: totalDays,
    total_hours: Math.round(totalHours * 10) / 10,
  };
}

/**
 * Kode shift sebuah entri, diurutkan menurut jam mulai (mis. ['OP', 'OS']).
 */
function entryShiftCodes(entry, shiftCodeMap) {
  if (!entry) return [];
  const codes = [entry.shift_code, entry.shift_code_2].filter(Boolean);
  if (codes.length < 2 || !shiftCodeMap) return codes;
  const startOf = (c) => parseTimeToMinutes(shiftCodeMap.get(c)?.start_time) ?? 9999;
  return codes.sort((a, b) => startOf(a) - startOf(b));
}

/** Label tampilan sebuah entri: "OP" atau "OP/OS". */
function entryShiftLabel(entry, shiftCodeMap) {
  return entryShiftCodes(entry, shiftCodeMap).join('/');
}

/**
 * Kolom schedule_entries.shift_code_2 (migration 033) sudah ada? Hasil di-cache;
 * bila belum ada dicek ulang tiap 60 detik agar fitur jadwal tetap jalan sebelum migration.
 */
let shiftCode2Cache = { value: null, at: 0 };
async function hasShiftCode2Column(db) {
  const now = Date.now();
  if (shiftCode2Cache.value === true) return true;
  if (shiftCode2Cache.value === false && now - shiftCode2Cache.at < 60000) return false;
  const { rows } = await db.query(
    `SELECT 1 FROM information_schema.columns
     WHERE table_name = 'schedule_entries' AND column_name = 'shift_code_2' LIMIT 1`
  );
  shiftCode2Cache = { value: rows.length > 0, at: now };
  return shiftCode2Cache.value;
}

/**
 * Validasi ketat pengajuan tukar dinas (dipakai saat create & saat admin approve).
 */
async function validateShiftSwapRequest(client, { requesterId, targetId, requesterDate, targetDate }) {
  if (!requesterId || !targetId) {
    const err = new Error('Pegawai pengaju dan tujuan wajib diisi.');
    err.statusCode = 400;
    throw err;
  }
  if (Number(requesterId) === Number(targetId)) {
    const err = new Error('Tidak dapat mengajukan tukar dinas dengan diri sendiri.');
    err.statusCode = 400;
    throw err;
  }
  if (!DATE_RE.test(requesterDate || '') || !DATE_RE.test(targetDate || '')) {
    const err = new Error('Format tanggal tidak valid (gunakan YYYY-MM-DD).');
    err.statusCode = 400;
    throw err;
  }

  const witaNow = getWitaNow();
  // Rule 1: Tidak bisa untuk hari sebelumnya
  if (requesterDate < witaNow.dateStr || targetDate < witaNow.dateStr) {
    const err = new Error('Tukar dinas ditolak: Tanggal shift tidak boleh kurang dari hari ini.');
    err.statusCode = 400;
    throw err;
  }

  // Rule 2: Validasi jadwal bulan depan / status PUBLISHED
  const checkScheduleForDate = async (dateStr) => {
    const [y, m] = dateStr.split('-').map(Number);
    const isFutureMonth = y > witaNow.year || (y === witaNow.year && m > witaNow.month);
    const { rows } = await client.query(
      'SELECT * FROM monthly_schedules WHERE year = $1 AND month = $2',
      [y, m]
    );

    if (rows.length === 0 || rows[0].status === 'DRAFT') {
      const msg = isFutureMonth
        ? 'Tukar dinas ditolak: Jadwal untuk bulan depan belum diterbitkan oleh Admin.'
        : 'Tukar dinas ditolak: Jadwal untuk bulan tersebut belum diterbitkan oleh Admin.';
      const err = new Error(msg);
      err.statusCode = 400;
      throw err;
    }
    if (rows[0].status === 'ARCHIVED') {
      const err = new Error('Tukar dinas ditolak: Jadwal bulan tersebut sudah diarsipkan (read-only).');
      err.statusCode = 400;
      throw err;
    }
    return rows[0];
  };

  const requesterSchedule = await checkScheduleForDate(requesterDate);
  const targetSchedule = await checkScheduleForDate(targetDate);

  // Ambil entri shift kedua pegawai
  const fetchEntry = async (scheduleId, userId, dutyDate) => {
    const { rows } = await client.query(
      `SELECT se.*, sc.name AS shift_name, sc.is_protected_leave, sc.duration_hours, sc.counts_as_workday
       FROM schedule_entries se
       JOIN shift_codes sc ON sc.code = se.shift_code
       WHERE se.schedule_id = $1 AND se.user_id = $2 AND se.duty_date = $3`,
      [scheduleId, userId, dutyDate]
    );
    return rows[0] || null;
  };

  const requesterEntry = await fetchEntry(requesterSchedule.id, requesterId, requesterDate);
  const targetEntry = await fetchEntry(targetSchedule.id, targetId, targetDate);

  if (!requesterEntry) {
    const err = new Error(`Tukar dinas ditolak: Anda belum memiliki jadwal pada tanggal ${requesterDate}.`);
    err.statusCode = 400;
    throw err;
  }
  if (!targetEntry) {
    const err = new Error(`Tukar dinas ditolak: Rekan tujuan belum memiliki jadwal pada tanggal ${targetDate}.`);
    err.statusCode = 400;
    throw err;
  }

  // Rule 3: Proteksi Cuti & Status Non-Aktif (CUTI, DL, TB, POSMET)
  if (PROTECTED_LEAVE_CODES.has(requesterEntry.shift_code) || requesterEntry.is_protected_leave) {
    const err = new Error(
      `Tukar dinas ditolak: Anda berstatus ${requesterEntry.shift_code} (${requesterEntry.shift_name}) pada tanggal ${requesterDate} dan tidak dapat menukarkan tanggal tersebut.`
    );
    err.statusCode = 400;
    throw err;
  }

  if (PROTECTED_LEAVE_CODES.has(targetEntry.shift_code) || targetEntry.is_protected_leave) {
    const err = new Error(
      `Tukar dinas ditolak: Rekan tujuan sedang berstatus ${targetEntry.shift_code} (${targetEntry.shift_name}) pada tanggal ${targetDate}.`
    );
    err.statusCode = 400;
    throw err;
  }

  // Cek silang: pastikan rekan tidak berstatus CUTI/DL/TB/POSMET pada requesterDate, dan pengaju tidak berstatus tersebut pada targetDate
  const targetOnRequesterDate = await fetchEntry(requesterSchedule.id, targetId, requesterDate);
  if (
    targetOnRequesterDate &&
    (PROTECTED_LEAVE_CODES.has(targetOnRequesterDate.shift_code) || targetOnRequesterDate.is_protected_leave)
  ) {
    const err = new Error(
      `Tukar dinas ditolak: Rekan tujuan sedang berstatus ${targetOnRequesterDate.shift_code} pada tanggal ${requesterDate}.`
    );
    err.statusCode = 400;
    throw err;
  }

  const requesterOnTargetDate = await fetchEntry(targetSchedule.id, requesterId, targetDate);
  if (
    requesterOnTargetDate &&
    (PROTECTED_LEAVE_CODES.has(requesterOnTargetDate.shift_code) || requesterOnTargetDate.is_protected_leave)
  ) {
    const err = new Error(
      `Tukar dinas ditolak: Anda sedang berstatus ${requesterOnTargetDate.shift_code} pada tanggal ${targetDate}.`
    );
    err.statusCode = 400;
    throw err;
  }

  return {
    requesterSchedule,
    targetSchedule,
    requesterEntry,
    targetEntry,
  };
}

module.exports = {
  PROTECTED_LEAVE_CODES,
  getWitaNow,
  isTimeInShiftWindow,
  formatDateStr,
  addDays,
  computeUserSummary,
  entryShiftCodes,
  entryShiftLabel,
  hasShiftCode2Column,
  validateShiftSwapRequest,
};
