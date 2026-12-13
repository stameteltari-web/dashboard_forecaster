// Kunci draf form di localStorage (lihat hooks/useFormSession.js).
export const FORM_SESSION_PREFIX = 'formSession:v1:';

/** Hapus semua draf form di browser ini (dipanggil saat logout). */
export function clearAllFormSessions() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(FORM_SESSION_PREFIX))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    /* localStorage tidak tersedia */
  }
}
