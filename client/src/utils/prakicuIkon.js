/**
 * Mengenali ikon cuaca pada infografis prakicu dari warna pikselnya, tanpa AI.
 * Bergantung pada tata letak template 4:5 yang tetap (kolom ikon, jarak baris, dan kompas angin di kanan).
 */
export const LEBAR = 1080;
export const TINGGI = 1350;
const KOLOM = [427, 529, 629, 731]; // Pagi, Siang, Malam, Dini Hari
const BARIS_AWAL = 380.5;
const JARAK_BARIS = 63.9;
const MAKS_BARIS = 12;
const PITA = 4; // ikon dibagi 4 pita mendatar
const BATAS_JARAK = 0.42; // lebih jauh dari semua acuan = tidak dikenali
const BATAS_RASIO = 0.8; // terlalu mirip dengan acuan kedua = tidak dikenali

/** Bagian piksel kuning, putih, abu, dan gelap di tiap pita ikon. */
export function ciriIkon(px, cx, cy) {
  const ciri = [];
  const tinggi = 64 / PITA;
  for (let p = 0; p < PITA; p += 1) {
    const n = [0, 0, 0, 0];
    for (let y = cy - 32 + p * tinggi; y < cy - 32 + (p + 1) * tinggi; y += 1) {
      for (let x = cx - 38; x < cx + 38; x += 1) {
        const i = (y * LEBAR + x) * 4;
        const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        if (r > 215 && g > 115 && b < 130) n[0] += 1;
        else if (min > 225) n[1] += 1;
        else if (max < 95) n[3] += 1;
        else if (max - min < 45 && max < 215) n[2] += 1;
      }
    }
    n.forEach((v) => ciri.push(v / (76 * tinggi)));
  }
  return ciri;
}

/** Ciri rata-rata tiap jenis ikon: 4 pita x [kuning, putih, abu, gelap]. Dari ikon tabel (4 jenis pertama) dan ikon legenda. */
const ACUAN = {
  'Cerah Berawan': [[0.074, 0, 0.135, 0, 0.25, 0.05, 0.13, 0, 0.009, 0.189, 0.304, 0, 0, 0.069, 0.109, 0]],
  'Hujan Ringan': [[0, 0.21, 0.08, 0, 0, 0.131, 0.131, 0, 0, 0, 0.096, 0, 0, 0, 0.031, 0]],
  'Berawan Tebal': [[0, 0.065, 0.021, 0, 0, 0.612, 0.094, 0, 0, 0.367, 0.108, 0, 0, 0.008, 0.024, 0]],
  'Berawan': [[0.073, 0, 0.073, 0, 0.082, 0.351, 0.049, 0, 0, 0.499, 0.161, 0, 0, 0.18, 0.052, 0]],
  'Cerah': [[0.06, 0, 0.117, 0, 0.481, 0, 0.103, 0, 0.477, 0, 0.095, 0, 0.046, 0, 0.103, 0]],
  'Udara Kabur': [[0, 0, 0.029, 0, 0.116, 0.192, 0.032, 0, 0.057, 0.289, 0.039, 0, 0, 0, 0.051, 0]],
  'Petir': [[0.035, 0, 0.051, 0, 0.241, 0, 0.055, 0, 0.101, 0, 0.071, 0, 0.005, 0, 0.045, 0]],
  'Kabut/Asap': [[0, 0.21, 0.007, 0, 0, 0.366, 0.191, 0, 0, 0, 0.471, 0, 0, 0, 0.011, 0]],
  'Hujan Sedang': [[0, 0, 0.52, 0, 0, 0, 0.437, 0, 0, 0, 0.001, 0, 0, 0, 0, 0]],
  'Hujan Lebat': [[0, 0, 0.168, 0.485, 0, 0, 0.103, 0.653, 0, 0, 0.089, 0.059, 0, 0, 0.003, 0]],
  'Hujan Petir': [[0, 0, 0.183, 0.475, 0.094, 0, 0.112, 0.524, 0.067, 0, 0.086, 0.03, 0.001, 0, 0.058, 0.001]],
};

export function kenaliIkon(ciri, acuan = ACUAN) {
  const urut = Object.entries(acuan)
    .map(([nama, list]) => ({ nama, jarak: Math.min(...list.map((a) => Math.hypot(...a.map((v, i) => v - ciri[i])))) }))
    .sort((a, b) => a.jarak - b.jarak);
  return urut[0].jarak <= BATAS_JARAK && urut[0].jarak <= BATAS_RASIO * urut[1].jarak ? urut[0].nama : '';
}

const pusatBaris = (i) => Math.round(BARIS_AWAL + JARAK_BARIS * i);

/** Baris lokasi ada bila lingkaran gelap kompas angin terlihat di kanan. */
function adaBaris(px, i) {
  const cy = pusatBaris(i);
  let gelap = 0;
  for (let y = cy - 20; y <= cy + 20; y += 1) {
    for (let x = 895; x < 940; x += 1) {
      const o = (y * LEBAR + x) * 4;
      if (Math.max(px[o], px[o + 1], px[o + 2]) < 95) gelap += 1;
    }
  }
  return gelap / (41 * 45) > 0.4;
}

/** @returns {string[][]} per baris: nama cuaca [Pagi, Siang, Malam, Dini Hari], '' bila tidak dikenali. */
export function bacaIkon(px, acuan = ACUAN) {
  const hasil = [];
  for (let i = 0; i < MAKS_BARIS && adaBaris(px, i); i += 1) {
    hasil.push(KOLOM.map((x) => kenaliIkon(ciriIkon(px, x, pusatBaris(i)), acuan)));
  }
  return hasil;
}

/** Berkas gambar → hasil bacaIkon. Kosong bila rasionya bukan 4:5 atau tabelnya tidak ditemukan. */
export async function bacaIkonDariBerkas(file) {
  const bmp = await createImageBitmap(file);
  try {
    if (Math.abs(bmp.width / bmp.height - LEBAR / TINGGI) > 0.01) return [];
    const canvas = document.createElement('canvas');
    canvas.width = LEBAR;
    canvas.height = TINGGI;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, LEBAR, TINGGI);
    return bacaIkon(ctx.getImageData(0, 0, LEBAR, TINGGI).data);
  } finally {
    bmp.close();
  }
}
