import api from '@/api/client';

export function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const PESAN = { created: 'Met Report tersimpan.', updated: 'Met Report yang tersimpan diperbarui.', unchanged: 'Met Report ini sudah tersimpan.' };

/**
 * Simpan Met Report. Bila akan menimpa laporan petugas lain atau COR, pengguna ditanya dulu.
 * @param {{ fields: object, observerId?: number|null }} payload
 * @returns {Promise<{ item: object|null, message: string, declined?: boolean }>} tidak pernah melempar galat
 */
export async function storeMetReport(payload) {
  const run = async (force) => {
    const { item, result } = await api.saveMetReport({ ...payload, force });
    return { item, message: PESAN[result] };
  };
  try {
    try {
      return await run(false);
    } catch (err) {
      if (err.data?.code !== 'SUDAH_ADA') throw err;
      if (!window.confirm(`${err.message}\n\nGanti dengan laporan ini?`)) return { item: null, declined: true, message: 'Laporan yang tersimpan tidak diganti.' };
      return await run(true);
    }
  } catch (err) {
    return { item: null, message: `Belum tersimpan: ${err.message || 'gagal menghubungi server.'}` };
  }
}
