export const CANVAS_W = 1080;
export const CANVAS_H = 1350;
export const SAFE_TOP = 130;
export const SAFE_BOTTOM = 80;

export const BMKG_COLORS = [
  { name: 'Deep Navy', hex: '#182168' },
  { name: 'Royal Blue', hex: '#1A499A' },
  { name: 'Sky Blue', hex: '#4D99D3' },
  { name: 'Lime Green', hex: '#8DC341' },
  { name: 'Natural Green', hex: '#60A945' },
  { name: 'Sunshine Yellow', hex: '#FAC016' },
  { name: 'Orange Blossom', hex: '#F36821' },
  { name: 'Piercing Red', hex: '#DD101A' },
  { name: 'Earth Brown', hex: '#7F4924' },
  { name: 'Light Grey', hex: '#E6E7E8' },
  { name: 'Abu Logo', hex: '#EDEDED' },
  { name: 'Putih', hex: '#FFFFFF' },
  { name: 'Hitam', hex: '#000000' },
];
// Warna isi & teks turunan yang dipakai panduan/template (tidak dianggap di luar palet).
export const DERIVED_COLORS = ['#1F2937', '#4B5563', '#F3F8FD', '#FEF3C7', '#FDDCB5', '#F9A066', '#FBC4C8', '#C9E4F7'];

export const FONTS = [
  { label: 'Poppins', value: "'Poppins', 'Segoe UI', Arial, sans-serif", brand: true },
  { label: 'Nunito', value: "'Nunito', 'Segoe UI', Arial, sans-serif", brand: true },
  { label: 'Arial', value: 'Arial, sans-serif' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Courier New', value: "'Courier New', monospace" },
];
export const FONT_WEIGHTS = ['400', '500', '600', '700', '800', '900'];

export const TEXT_SHADOWS = [
  { label: 'Tanpa', value: 'none' },
  { label: 'Judul BMKG', value: '3px 3px 0 #182168, 5px 5px 0 #182168' },
  { label: 'Aksen kuning', value: '3px 3px 0 #FAC016' },
  { label: 'Lembut', value: '0 3px 8px rgba(0,0,0,0.45)' },
];
export const BOX_SHADOWS = [
  { label: 'Tanpa', value: 'none' },
  { label: 'Tegas navy', value: '0 6px 0 rgba(24,33,104,0.55)' },
  { label: 'Tipis biru', value: '0 6px 18px rgba(26,73,154,0.18)' },
  { label: 'Lembut', value: '0 8px 24px rgba(0,0,0,0.3)' },
];

const BASE = { position: 'absolute', left: '0px', top: '0px', 'pointer-events': 'auto', 'z-index': '3' };

/** Elemen bentuk dasar: html (penanda %VE%) + gaya awal. Posisi diisi saat dijatuhkan ke kanvas. */
export const SHAPES = {
  teks: {
    label: 'Teks',
    html: '<div %VE% data-ve-type="teks">Tulis teks di sini</div>',
    size: [460, 50],
    styles: { ...BASE, width: '460px', 'font-family': FONTS[0].value, 'font-size': '36px', 'font-weight': '700', 'line-height': '1.3', color: '#1A499A', 'white-space': 'pre-line' },
  },
  kotak: {
    label: 'Kotak',
    html: '<div %VE% data-ve-type="kotak"></div>',
    size: [360, 220],
    styles: { ...BASE, width: '360px', height: '220px', background: '#FFFFFF', 'border-radius': '24px', border: '3px solid #4D99D3' },
  },
  lingkaran: {
    label: 'Lingkaran',
    html: '<div %VE% data-ve-type="lingkaran"></div>',
    size: [200, 200],
    styles: { ...BASE, width: '200px', height: '200px', background: '#FAC016', 'border-radius': '50%' },
  },
  garis: {
    label: 'Garis',
    html: '<div %VE% data-ve-type="garis"></div>',
    size: [480, 6],
    styles: { ...BASE, width: '480px', height: '6px', background: '#60A945', 'border-radius': '3px' },
  },
};

export const imageElement = (src) => ({
  html: `<img %VE% data-ve-type="gambar" src="${src}" alt="" />`,
  size: [420, 300],
  styles: { ...BASE, width: '420px', height: '300px', 'object-fit': 'contain' },
});

export const iconElement = (svgHtml) => ({
  html: svgHtml.replace(/<svg\b/, '<svg %VE% data-ve-type="ikon"').replace(/ (class|aria-hidden)="[^"]*"/g, '').replace(/\s*\n\s*/g, ''),
  size: [120, 120],
  styles: { ...BASE, width: '120px', height: '120px', color: '#1A499A' },
});

export const dataElement = (expression, isImage) => (isImage
  ? { ...imageElement(`<%= ${expression} %>`) }
  : { ...SHAPES.teks, html: `<div %VE% data-ve-type="data"><%= ${expression} %></div>` });

export const STYLE_SOURCES = { awal: 'Versi awal', visual: 'Editor visual', kode: 'Kode EJS', pulihkan: 'Dipulihkan', impor: 'Impor file' };
