/** Pembantu halaman Prakicu Verifikator. Perhitungan verifikasi ada di server (server/utils/prakicuVerification.js). */
export const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

export const namaBulan = (month) => `${BULAN[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
export const tanggalPendek = (iso) => `${Number(iso.slice(8, 10))} ${BULAN[Number(iso.slice(5, 7)) - 1].slice(0, 3)} ${iso.slice(0, 4)}`;

export function hariDalamBulan(month) {
  const [y, m] = month.split('-').map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}

/** ["2026-11-07", …] → "7, 9, 12". */
export const daftarTanggal = (list) => list.map((t) => Number(t.slice(8, 10))).join(', ');

export const persen = (v, na = 'N/A') => (v === null || v === undefined ? na : `${(v * 100).toFixed(2).replace('.', ',')}%`);

/** "Petir" saja bukan hujan; "Hujan Petir" termasuk hujan. */
export const cuacaHujan = (cuaca) => /hujan/i.test(cuaca || '');

/** Prakiraan 4 periode → true / false / null (belum diisi). */
export function prakiraanHujan(row) {
  const isi = Object.values(row || {}).filter(Boolean);
  return isi.length ? isi.some(cuacaHujan) : null;
}

/** Isi sel curah hujan → { isi: bentuk simpan } atau { salah: true }. Aturan sama dengan parseCh di server. */
export function normalCh(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return { isi: '' };
  if (/^[-–—]$/.test(text)) return { isi: '-' };
  if (/^ttu$/i.test(text)) return { isi: 'TTU' };
  if (!/^\d+([.,]\d+)?$/.test(text)) return { salah: true };
  const mm = Number(text.replace(',', '.'));
  if (mm > 1000 && mm !== 8888 && mm !== 9999) return { salah: true };
  return { isi: String(Math.round(mm * 100) / 100) };
}
export const tampilCh = (isi) => String(isi ?? '').replace('.', ',');

/** CH tersimpan → true / false / null (9999 atau kosong = tidak ada data). */
export function chHujan(isi) {
  if (!isi || isi === '9999') return null;
  if (isi === '-') return false;
  return isi === 'TTU' || Number(isi) > 0;
}

const namaPolos = (s) => String(s || '').split(',')[0].toLowerCase().replace(/[^a-z]+/g, ' ').trim();
/** Nama pada gambar ("I Ketut …, S.Tr") → akun forecaster dengan nama yang sama, tanpa melihat gelar. */
export function cariForecaster(nama, forecasters) {
  const target = namaPolos(nama);
  const cocok = target ? forecasters.filter((f) => namaPolos(f.name) === target) : [];
  return cocok.length === 1 ? cocok[0] : null;
}

export function unduh({ blob, fileName }) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
