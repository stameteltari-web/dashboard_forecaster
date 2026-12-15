/**
 * Slot jam Flight Document (UTC) dan jendela pengisian ±1 jam.
 * Logika sama dengan server/utils/flightDocSlots.js (kartu status dashboard) — ubah keduanya bersamaan.
 */
export const UTC_HOURS = ['00', '03', '06', '21'];
export const ONE_HOUR_MS = 60 * 60 * 1000;

/** Status slot: belum waktunya (< -1 jam), tersedia (±1 jam), atau lewat (> +1 jam). */
export function getHourSlotStatus(dateStr, hourStr, nowMs = Date.now()) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return { allowed: false, reason: 'no_date', label: 'Pilih tanggal dulu' };
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const slotMs = Date.UTC(y, m - 1, d, parseInt(hourStr, 10), 0, 0);
  const diffMs = nowMs - slotMs;
  if (diffMs > ONE_HOUR_MS) {
    return { allowed: false, reason: 'expired', label: 'Lewat +1 jam' };
  }
  if (diffMs < -ONE_HOUR_MS) {
    return { allowed: false, reason: 'too_early', label: 'Belum waktunya (-1 jam)' };
  }
  return { allowed: true, reason: 'ok', diffAbs: Math.abs(diffMs), label: 'Tersedia' };
}
