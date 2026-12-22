import { lazy } from 'react';

const RELOAD_KEY = 'lazyReloadAt';
const RELOAD_GAP_MS = 60000;

/**
 * React.lazy yang tahan gangguan sesaat: berkas halaman dicoba sekali lagi, lalu halaman dimuat ulang
 * satu kali (berkas lama hilang setelah deploy baru). Bila tetap gagal, error diteruskan ke ErrorBoundary.
 */
export default function lazyWithRetry(importer) {
  return lazy(async () => {
    try {
      return await importer();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 800));
      try {
        return await importer();
      } catch (err) {
        let canReload = false;
        try {
          canReload = Date.now() - Number(sessionStorage.getItem(RELOAD_KEY) || 0) > RELOAD_GAP_MS;
          if (canReload) sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
        } catch {
          canReload = false; // tanpa sessionStorage, jangan ambil risiko muat ulang berulang
        }
        if (!canReload) throw err;
        window.location.reload();
        return new Promise(() => {}); // tetap tampilkan "Memuat halaman..." sampai muat ulang
      }
    }
  });
}
