/** Pembantu halaman CLIMAT. Semua hitungan dan penyandian ada di server (server/utils/climat.js). */

/** Teks sel → { kosong } | { nilai: angka } | { nilai: null } ("/" = tidak ada data) | { salah }. */
export function bacaSel(teks, param) {
  const t = String(teks ?? '').trim().replace(',', '.');
  if (!t) return { kosong: true };
  if (/^\/+$/.test(t)) return { nilai: null };
  const v = Number(t);
  if (!/^-?\d+(\.\d+)?$/.test(t) || v < param.min || v > param.max) return { salah: true };
  return { nilai: v };
}

export const tampil = (v, desimal) => {
  if (v === null || v === undefined) return '/';
  return (desimal === undefined ? String(v) : v.toFixed(desimal)).replace('.', ',');
};

/** Batas kirim: tanggal 4 bulan berikutnya, 03.00 UTC (Peraturan BMKG 5/2022 pasal 13). */
export const batasKirim = (bulan) => new Date(Date.UTC(Number(bulan.slice(0, 4)), Number(bulan.slice(5, 7)), 4, 3));

export const bulanSebelum = (bulan) => new Date(Date.UTC(Number(bulan.slice(0, 4)), Number(bulan.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7);

/** Heading buletin dengan waktu kirim UTC saat ini (DDHHmm). */
export function buatHeading({ heading, icao }) {
  const w = new Date().toISOString();
  return `${heading} ${icao} ${w.slice(8, 10)}${w.slice(11, 13)}${w.slice(14, 16)}`;
}

/** Ubah satu koreksi; `hapus` mengembalikan ke hitungan. */
export function ubahKoreksi(koreksi, tgl, id, nilai, hapus) {
  const row = { ...koreksi[tgl] };
  if (hapus) delete row[id]; else row[id] = nilai;
  const baru = { ...koreksi };
  if (Object.keys(row).length) baru[tgl] = row; else delete baru[tgl];
  return baru;
}
