/** Jam mulai–selesai shift sebuah entri jadwal, dan pilihan shift yang relevan saat ini. Fungsi murni (tanpa database). */
const { entryShiftCodes } = require('./scheduleHelpers');

const HOUR = 3600000;
const RECENT_MS = 12 * HOUR; // shift yang sudah selesai masih ditampilkan selama ini

const witaMs = (dateStr, time) => Date.parse(`${dateStr}T${String(time).slice(0, 5)}:00+08:00`);

/** Entri jadwal → rentang dinas { label, start, end } (ms); dua shift bersambung (OP/OS) menjadi satu rentang. */
function dutyWindows(entry, shiftCodeMap) {
  const list = [];
  for (const code of entryShiftCodes(entry, shiftCodeMap)) {
    const sc = shiftCodeMap.get(code);
    if (!sc?.start_time || !sc?.end_time) continue; // libur, cuti, dinas luar
    const start = witaMs(entry.duty_date, sc.start_time);
    let end = witaMs(entry.duty_date, sc.end_time);
    if (end <= start) end += 24 * HOUR; // lewat tengah malam
    const last = list[list.length - 1];
    if (last && last.end === start) { last.end = end; last.label += `/${code}`; } else list.push({ label: code, start, end });
  }
  return list;
}

/**
 * Shift yang sedang berjalan; bila tidak ada, yang baru selesai (≤ 12 jam), lalu yang berikutnya hari ini.
 * @returns {{ label, start, end, state: 'active'|'done'|'next' }|null}
 */
function pickDuty(windows, nowMs) {
  const list = [...windows].sort((a, b) => a.start - b.start);
  const active = list.find((w) => w.start <= nowMs && nowMs < w.end);
  if (active) return { ...active, state: 'active' };
  const done = list.filter((w) => w.end <= nowMs && nowMs - w.end <= RECENT_MS).pop();
  const next = list.find((w) => w.start > nowMs);
  if (done && !(next && next.start - nowMs < nowMs - done.end)) return { ...done, state: 'done' };
  return next ? { ...next, state: 'next' } : null;
}

module.exports = { dutyWindows, pickDuty };
