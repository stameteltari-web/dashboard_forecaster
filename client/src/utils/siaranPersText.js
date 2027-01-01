// Siaran Pers: kalimat peringatan dini otomatis, deteksi faktor & istilah, dan bentuk data form ↔ server.
import { allKabupaten } from './wilayahHelpers';

const plain = (html) => (new DOMParser().parseFromString(String(html || '').replace(/<(br|\/p|\/li)[^>]*>/gi, ' '), 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim();
export const hasText = (html) => plain(html) !== '';

let seq = 0;
export const newId = () => `sp_${Date.now().toString(36)}_${(seq += 1)}`;
export const toPoints = (list) => (list?.length ? list : ['']).map((html) => ({ id: newId(), html }));
const fromPoints = (points) => points.map((p) => p.html).filter(hasText);

const gabung = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} dan ${list[list.length - 1]}`);

/** Satu kalimat per tingkat, dari yang paling lebat. wilayah = { kab/kota: id tingkat }. */
export function buildPdPoin({ wilayah, petir, angin, singkat }, tingkat) {
  const ikut = [petir && 'petir/kilat', angin && 'angin kencang'].filter(Boolean);
  const disertai = ikut.length ? ` disertai ${gabung(ikut)}${singkat ? ' berdurasi singkat' : ''}` : '';
  return [...tingkat].reverse().flatMap((t) => {
    const kab = allKabupaten.filter((k) => wilayah[k] === t.id);
    if (!kab.length) return [];
    const lokasi = kab.length === allKabupaten.length ? 'Seluruh Kabupaten/Kota di Nusa Tenggara Timur' : `Wilayah ${gabung(kab)}`;
    return [`Waspada potensi hujan dengan intensitas <b>${t.teks}</b>${disertai} di ${lokasi}.`];
  });
}

const normal = (s) => s.toLowerCase().replace(/[\u2010-\u2015-]/g, ' ').replace(/\s+/g, ' ');
const kata = (pola) => new RegExp(`(?<![\\p{L}\\d])${pola}(?![\\p{L}\\d])`, 'u');

/** Istilah yang disebut di teks. "Siklon Tropis" di dalam "Bibit Siklon Tropis" tidak dihitung. */
function cariIstilah(htmls, istilah) {
  const teks = normal(htmls.map(plain).join(' '));
  return istilah.filter((it) => {
    const t = it.id === 'siklon' ? teks.replace(/bibit siklon tropis/g, ' ') : teks;
    return it.pola.some((p) => kata(p).test(t));
  });
}

export const detectFaktor = (points, istilah) => cariIstilah(points.map((p) => p.html), istilah)
  .filter((it) => it.faktor).slice(0, 6).map((it) => ({ nama: it.nama, ket: it.ket }));

export const detectGlosarium = (htmls, istilah) => cariIstilah(htmls, istilah)
  .slice(0, 6).map((it) => ({ istilah: it.nama, arti: it.arti }));

const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
/** Bagian nomor sesudah nomor urut: "KKOE/XII/2026". Server menyusun nomor dengan aturan yang sama. */
export const nomorAkhir = (unit, tgl) => [unit, ROMAWI[Number(tgl.slice(5, 7)) - 1], tgl.slice(0, 4)].filter(Boolean).join('/');

export const tambahHari = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const selisihHari = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

export function emptyIsi(d = {}) {
  return {
    wilayahJudul: d.wilayahJudul || '', nomorDepan: d.nomorDepan || '', nomorUrut: '', nomorUnit: d.nomorUnit || '', ttdMode: 'tte',
    analisisJudul: d.analisisJudul || 'Analisis', analisis: toPoints([]), faktorManual: null, dampak: '',
    pdJudul: d.pdJudul || 'Peringatan Dini', wilayah: {}, petir: true, angin: true, singkat: true, pdManual: null,
    bagian: [],
    himbauanJudul: d.himbauanJudul || 'Himbauan', himbauan: (d.himbauan || []).map((h) => ({ id: newId(), ...h })),
    penutup: d.penutup || '', glosariumManual: null,
  };
}

// Per kolom, karena JSONB tidak menjaga urutan kunci.
const same = (a, b) => a.length === b.length && a.every((x, i) => Object.keys(b[i]).every((k) => x[k] === b[i][k]));
const semuaHtml = (isi) => [...isi.analisis, ...isi.bagian.flatMap((b) => b.isi), ...isi.himbauan].map((p) => p.html);

/** Isi tersimpan → state form. Faktor & glosarium yang sama dengan hasil deteksi tetap otomatis. */
export function isiFromServer(src, opts) {
  const isi = {
    ...emptyIsi(opts.defaults),
    ...Object.fromEntries(['wilayahJudul', 'nomorDepan', 'nomorUrut', 'nomorUnit', 'ttdMode', 'analisisJudul', 'dampak', 'pdJudul', 'wilayah',
      'petir', 'angin', 'singkat', 'himbauanJudul', 'penutup'].filter((k) => src[k] !== undefined).map((k) => [k, src[k]])),
    analisis: toPoints(src.analisis),
    pdManual: src.pdManual ? toPoints(src.pdPoin) : null,
    bagian: (src.bagian || []).map((b) => ({ ...b, id: newId(), isi: toPoints(b.isi) })),
    himbauan: (src.himbauan || []).map((h) => ({ ...h, id: newId() })),
  };
  const faktor = src.faktor || [];
  const glosarium = src.glosarium || [];
  isi.faktorManual = same(faktor, detectFaktor(isi.analisis, opts.istilah)) ? null : faktor;
  isi.glosariumManual = same(glosarium, detectGlosarium(semuaHtml(isi), opts.istilah)) ? null : glosarium;
  return isi;
}

/** Nilai yang dipakai dokumen & infografis: isian manual, atau hasil otomatis. */
export function turunan(isi, opts) {
  const istilah = opts?.istilah || [];
  return {
    faktor: isi.faktorManual ?? detectFaktor(isi.analisis, istilah),
    glosarium: isi.glosariumManual ?? detectGlosarium(semuaHtml(isi), istilah),
    pdOtomatis: buildPdPoin(isi, opts?.tingkat || []),
  };
}

export function isiToServer(isi, t) {
  const { faktorManual, glosariumManual, ...rest } = isi; // eslint-disable-line no-unused-vars
  return {
    ...rest,
    analisis: fromPoints(isi.analisis),
    faktor: t.faktor,
    glosarium: t.glosarium,
    pdManual: isi.pdManual != null,
    pdPoin: isi.pdManual ? fromPoints(isi.pdManual) : t.pdOtomatis,
    bagian: isi.bagian.map(({ judul, posisi, gaya, isi: p }) => ({ judul, posisi, gaya, isi: fromPoints(p) })),
    himbauan: isi.himbauan.map(({ html, ikon, ringkas }) => ({ html, ikon, ringkas })),
  };
}

/** Gambar diperkecil di browser (maks. 1600 px, JPEG) sebelum dikirim. */
export async function fileToImage(file) {
  if (!/^image\/(png|jpeg|webp)$/.test(file?.type || '')) throw new Error('Gambar harus PNG, JPG, atau WEBP');
  if (file.size > 15 * 1024 * 1024) throw new Error('Gambar terlalu besar (maks. 15 MB)');
  const img = await createImageBitmap(file).catch(() => { throw new Error('Gambar tidak dapat dibaca'); });
  const skala = Math.min(1, 1600 / Math.max(img.width, img.height));
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(img.width * skala));
  cv.height = Math.max(1, Math.round(img.height * skala));
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  img.close();
  return cv.toDataURL('image/jpeg', 0.86);
}
