// Pilihan dashboard (Observer/Forecaster) per akun di browser ini. Hanya mengatur tampilan, bukan hak akses.
const PREFIX = 'dashboardMode:v1:';

export const DASHBOARD_MODES = ['observer', 'forecaster'];
export const MODE_LABEL = { observer: 'Observer', forecaster: 'Forecaster' };

export const modeKey = (userId) => `${PREFIX}${userId}`;

/** Saran awal sebelum petugas memilih. */
export const suggestedMode = (user) => (user?.division === 'OBSERVASI' ? 'observer' : 'forecaster');

export function readMode(userId) {
  try {
    const saved = localStorage.getItem(modeKey(userId));
    return DASHBOARD_MODES.includes(saved) ? saved : null;
  } catch {
    return null;
  }
}

export function writeMode(userId, mode) {
  try { localStorage.setItem(modeKey(userId), mode); } catch { /* berlaku di tab ini saja */ }
}

/** Dipanggil saat logout, supaya login berikutnya ditanya lagi. */
export function clearDashboardModes() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k));
  } catch { /* localStorage tidak tersedia */ }
}
