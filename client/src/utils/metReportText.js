/** Perakit teks MET REPORT untuk WhatsApp. Spasi & tab label sama dengan format yang dipakai petugas El Tari. */

const HPA_TO_INHG = 0.0295299831;

/** "1008,4" / "1008.4" → 1008.4; kosong atau bukan angka → null. */
export function parseNumber(v) {
  const s = String(v ?? '').trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

/** hPa dibulatkan ke bawah (SOP AWOS 001/2022 Lampiran III). Toleransi kecil untuk pecahan biner. */
export const wholeHpa = (hpa) => String(Math.floor(hpa + 1e-6));
export const toInch = (hpa) => (hpa * HPA_TO_INHG).toFixed(2);

const LINES = [
  ['wind', 'WIND\t             : ', (f) => f.wind],
  ['vis', 'VIS\t                     : ', (f) => f.vis],
  ['rvr', 'RVR\t                     : ', (f) => f.rvr],
  ['weather', 'WEATHER         : ', (f) => f.weather],
  ['cloud', 'CLOUD\t             : ', (f) => f.cloud],
  ['temp', 'TT/TD\t             : ', (f) => f.temp],
  ['qnh', 'QNH\t             : ', (f, p) => p.qnh],
  ['qfe', 'QFE\t             : ', (f, p) => p.qfe],
  ['rmk', 'RMK\t             : ', (f) => f.rmk],
  ['trend', 'TREND\t             : ', (f) => f.trend],
];

/**
 * @param {object} f isian laporan (lihat server/utils/metReport.js)
 * @param {{ qnh: string, qfe: string }} pressure teks tekanan siap tulis, mis. "1008/29.78"
 */
export function buildMetReportText(f, pressure) {
  const head = [f.jenis, f.cor ? 'COR' : '', f.icao, f.lokasi ? `(${f.lokasi})` : ''].filter(Boolean).join(' ');
  const body = LINES
    .map(([key, label, get]) => [key, label, String(get(f, pressure) || '').trim()])
    .filter(([key, , value]) => key !== 'rvr' || value) // RVR hanya ditulis bila dilaporkan
    .map(([, label, value]) => `${label}${value || '-'}`);
  return [
    head,
    `DATE\t             : ${f.tanggal || '-'}`,
    `TIME                  : ${f.jam ? `${f.jam} UTC` : '-'}`,
    '================',
    ...body,
  ].join('\n');
}

/**
 * Teks dengan label selebar 8 huruf, untuk huruf monospace: titik dua sejajar di semua browser dan di WhatsApp.
 * Tombol Salin tetap memakai spasi & tab contoh petugas.
 */
export const alignMono = (text) => text.split('\n').map((line) => line.replace(/^([A-Z/]+)\s+: /, (_, label) => `${label.padEnd(8)}: `)).join('\n');

/** Teks Kirim ke WA: judul tebal, isinya satu blok monospace WhatsApp (```…```). Huruf di dalam blok tidak bisa ditebalkan. */
export function whatsappText(text) {
  const [head, ...body] = alignMono(text.replace(/`/g, "'")).split('\n');
  return `*${head.trim()}*\n\`\`\`${body.join('\n')}\`\`\``;
}
