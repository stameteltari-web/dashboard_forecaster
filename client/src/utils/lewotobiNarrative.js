/**
 * Info Cuaca Kawasan G. Lewotobi Laki-Laki — fungsi murni perangkai teks dari pilihan form.
 * Hasilnya ditampilkan sebagai "Narasi otomatis" dan boleh diedit manual sebelum disimpan.
 */

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

export const DURASI_OPTIONS = [1, 2, 3];

/** Kode cuaca umumnya untuk mode Normal (sama dengan kode Mingguan). */
export const CUACA_CODES = [
  { id: 'C', label: 'Cerah' },
  { id: 'CB', label: 'Cerah Berawan' },
  { id: 'B', label: 'Berawan' },
  { id: 'BT', label: 'Berawan Tebal' },
];

/** 'YYYY-MM-DD' → '09 Desember 2026'. */
export function tanggalPanjang(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return '';
  return `${iso.slice(8, 10)} ${BULAN[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
}

/** Normalisasi input jam ('11', '1100', '11:00', '11.0') → 'HH.MM' atau '' bila tidak valid. */
export function normalizeJam(raw) {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  let h;
  let m;
  if (/^\d{1,2}$/.test(digits)) { h = Number(digits); m = 0; }
  else if (/^\d{3,4}$/.test(digits)) { h = Number(digits.slice(0, -2)); m = Number(digits.slice(-2)); }
  else return '';
  if (h > 23 || m > 59) return '';
  return `${String(h).padStart(2, '0')}.${String(m).padStart(2, '0')}`;
}

/** Jam mulai + durasi → { tgl, jam } berakhir (bisa melewati tengah malam). Sama dengan server. */
export function computeEnd(tgl, jam, durasi) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl || '') || !/^\d{2}\.\d{2}$/.test(jam || '')) return { tgl: '', jam: '' };
  const [h, m] = jam.split('.').map(Number);
  const d = new Date(`${tgl}T00:00:00Z`);
  d.setUTCMinutes(h * 60 + m + Number(durasi || 0) * 60);
  const pad = (n) => String(n).padStart(2, '0');
  return {
    tgl: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    jam: `${pad(d.getUTCHours())}.${pad(d.getUTCMinutes())}`,
  };
}

/** ['A','B','C'] → 'A, B dan C'. */
export function joinIndo(list) {
  const arr = (list || []).filter(Boolean);
  if (arr.length <= 1) return arr[0] || '';
  return `${arr.slice(0, -1).join(', ')} dan ${arr[arr.length - 1]}`;
}

export function cuacaText(a, b) {
  const la = CUACA_CODES.find((c) => c.id === a)?.label || '';
  const lb = CUACA_CODES.find((c) => c.id === b)?.label || '';
  if (la && lb && la !== lb) return `${la} – ${lb}`;
  return la || lb;
}

/** Urutkan 2 kode cuaca sesuai urutan C → BT. */
export function orderCuaca(a, b) {
  const idx = (x) => CUACA_CODES.findIndex((c) => c.id === x);
  if (a && b && idx(a) > idx(b)) return [b, a];
  return [a, b];
}

const kecList = (list) => joinIndo((list || []).map((k) => `Kec. ${k}`));

/** Narasi kondisi cuaca (paragraf utama). */
export function buildNarasi(f, intensitasOptions = []) {
  const kec = f.input?.kecamatan || [];
  if (f.mode === 'NORMAL') {
    const wilayah = kec.length ? joinIndo(kec.map((k) => `Kecamatan ${k}`)) : 'Kecamatan Wulanggitang dan Kecamatan Ile Bura';
    const cuaca = f.input?.cuacaText || cuacaText(f.input?.cuacaA, f.input?.cuacaB) || '…';
    return `Kondisi cuaca di sekitar wilayah Gunung Lewotobi Laki-Laki ${wilayah} Kabupaten Flores Timur: ${cuaca}.`;
  }
  const it = intensitasOptions.find((x) => x.id === f.input?.intensitas);
  const intensitas = it ? it.label.toLowerCase() : '…';
  const extras = [f.input?.petir && 'kilat/petir', f.input?.angin && 'angin kencang'].filter(Boolean);
  const disertai = extras.length ? ` yang dapat disertai ${joinIndo(extras)}` : '';
  const end = computeEnd(f.tglId, f.jamMulai, f.durasiJam);
  const rincian = (f.input?.rincian || '').trim();
  const wilayah = kec.length ? kecList(kec) : '…';
  let text = `Berpotensi terjadi hujan dengan intensitas ${intensitas}${disertai} berdurasi singkat pada tanggal ${tanggalPanjang(f.tglId)} pkl. ${f.jamMulai || '…'} WITA di wilayah ${wilayah}${rincian ? ` (${rincian})` : ''} dan sekitarnya. Kondisi ini diperkirakan masih berlangsung hingga tanggal ${tanggalPanjang(end.tgl)} pkl. ${end.jam || '…'} WITA.`;
  if (f.input?.arah) {
    text += ` Awan hujan terpantau bergerak dari ${f.input.arah}${f.input?.radarArrow ? ' (sesuai arah panah)' : ''}${f.input?.kecepatan ? ` secara ${f.input.kecepatan}` : ''}.`;
  }
  return text;
}

/** Teks potensi dampak (mode PD). */
export function buildDampak(f) {
  const d = f.input?.dampak || [];
  if (!d.length) return '';
  const lokasi = f.input?.dampakLokasiMode === 'custom' ? f.input?.dampakKecamatan : f.input?.kecamatan;
  return `${joinIndo(d)}${lokasi?.length ? ` di ${kecList(lokasi)}` : ''} dan sekitarnya.`;
}

/** Rekomendasi bawaan; {LEVEL} → WASPADA/SIAGA/AWAS. */
export function buildRekomendasi(mode, settings, level) {
  const list = mode === 'PD' ? settings?.rekomendasiPd : settings?.rekomendasiNormal;
  return (list || []).map((t) => t.replace(/\{LEVEL\}/g, level || 'WASPADA'));
}

/** Arah datangnya awan → sudut panah (derajat, 0 = menunjuk ke atas/utara). Awan dari Timur bergerak ke Barat. */
export const ARAH_SUDUT = {
  Utara: 180, 'Timur Laut': 225, Timur: 270, Tenggara: 315, Selatan: 0, 'Barat Daya': 45, Barat: 90, 'Barat Laut': 135,
};
