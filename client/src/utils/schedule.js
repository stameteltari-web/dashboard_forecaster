// Tanggal dan aturan jadwal dinas (WITA), dipakai kalender dan form tukar dinas.
export const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
/** Status yang tidak boleh ditukar. */
export const PROTECTED_CODES = new Set(['CUTI', 'DL', 'TB', 'POSMET']);

export const witaToday = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
export const monthOf = (date) => { const [year, month] = date.split('-').map(Number); return { year, month }; };
export const longDate = (date, opts = {}) => new Date(`${date}T00:00:00Z`).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC', ...opts });
export const shortDate = (date) => longDate(date, { weekday: 'short', month: 'short' });
export const entryLabel = (e) => (e ? [e.shift_code, e.shift_code_2].filter(Boolean).join('/') : '');
export const isPublished = (schedule) => Boolean(schedule && schedule.status !== 'DRAFT');
export const shiftHours = (sc) => (sc?.start_time && sc?.end_time ? `${sc.start_time.slice(0, 5).replace(':', '.')}–${sc.end_time.slice(0, 5).replace(':', '.')} WITA` : '');

/**
 * Pemeriksaan sebelum mengajukan tukar dinas (server memeriksa ulang).
 * reqMonth/tgtMonth: respons GET /schedules/my untuk bulan tanggal pengaju dan tanggal rekan.
 * @returns {{ error?: string, hint?: string }|null} hint = isian belum lengkap; null = boleh dikirim
 */
export function checkSwap({ requesterDate, targetId, targetDate }, reqMonth, tgtMonth, today) {
  if (!requesterDate || !targetDate) return { hint: 'Pilih tanggal dinas Anda dan tanggal dinas rekan.' };
  if (requesterDate < today || targetDate < today) return { error: 'Tanggal dinas tidak boleh sebelum hari ini.' };
  if (!reqMonth || !tgtMonth) return { hint: 'Memuat jadwal…' };
  for (const [date, data] of [[requesterDate, reqMonth], [targetDate, tgtMonth]]) {
    const { year, month } = monthOf(date);
    if (!isPublished(data.schedule)) return { error: `Jadwal ${MONTH_NAMES[month - 1]} ${year} belum diterbitkan.` };
    if (data.schedule.status === 'ARCHIVED') return { error: `Jadwal ${MONTH_NAMES[month - 1]} ${year} sudah diarsipkan.` };
  }
  const mine = (data, date) => data.myEntries.find((e) => e.duty_date === date);
  const peer = (data, date) => data.peerEntries.find((e) => Number(e.user_id) === Number(targetId) && e.duty_date === date);
  const own = mine(reqMonth, requesterDate);
  if (!own) return { error: `Anda tidak punya jadwal pada ${longDate(requesterDate)}.` };
  if (PROTECTED_CODES.has(own.shift_code)) return { error: `Anda berstatus ${own.shift_code} pada ${longDate(requesterDate)}, jadi tidak bisa ditukar.` };
  if (!targetId) return { hint: 'Pilih rekan tujuan.' };
  const theirs = peer(tgtMonth, targetDate);
  if (!theirs) return { error: `Rekan tujuan tidak punya jadwal pada ${longDate(targetDate)}.` };
  if (PROTECTED_CODES.has(theirs.shift_code)) return { error: `Rekan tujuan berstatus ${theirs.shift_code} pada ${longDate(targetDate)}.` };
  const theirsOnMine = peer(reqMonth, requesterDate);
  if (theirsOnMine && PROTECTED_CODES.has(theirsOnMine.shift_code)) return { error: `Rekan tujuan berstatus ${theirsOnMine.shift_code} pada ${longDate(requesterDate)}.` };
  const ownOnTheirs = mine(tgtMonth, targetDate);
  if (ownOnTheirs && PROTECTED_CODES.has(ownOnTheirs.shift_code)) return { error: `Anda berstatus ${ownOnTheirs.shift_code} pada ${longDate(targetDate)}.` };
  return null;
}
