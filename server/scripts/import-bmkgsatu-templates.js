/**
 * Isi template bersama Sinoptik BMKGSatu: kombinasi awan yang umum (tabel bmkgsatu_templates, migration 042).
 *
 *   node scripts/import-bmkgsatu-templates.js              → tampilkan rencana saja
 *   node scripts/import-bmkgsatu-templates.js --jalankan   → tambahkan yang namanya belum ada
 *
 * Template yang sudah ada (termasuk yang diubah admin) tidak disentuh. Template bawaan yang dihapus admin
 * akan ditambahkan lagi bila skrip dijalankan ulang.
 *
 * Isinya hanya kode CL/CM/CH dan jenis awan. Jumlah, tinggi, arah, dan tutupan langit SENGAJA kosong: itu hasil
 * pengamatan, dan formulir BMKGSatu menolak Preview sebelum petugas mengisinya.
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env'), quiet: true });

const GENUS = { Ci: '0', Cc: '1', Cs: '2', Ac: '3', As: '4', Ns: '5', Sc: '6', St: '7', Cu: '8', Cb: '9' };
const LEVELS = [['rendah', 'CL', 3], ['menengah', 'CM', 2], ['tinggi', 'CH', 2]];

// [nama, rendah, menengah, tinggi]. Nama = jenis + kode CL/CM/CH; jenis tanpa angka = lapisan tambahan. Tiap tingkat 'kode Jenis Jenis…'. '0' = tidak ada awan, '/' = tidak terlihat.
// Jenis harus termasuk yang diizinkan formulir untuk kode itu (dicek 2026-12-31).
const TEMPLATES = [
  ['Ci1', '0', '0', '1 Ci'],
  ['Ci2', '0', '0', '2 Ci'],
  ['Cs8', '0', '0', '8 Cs'],
  ['Ac3', '0', '3 Ac', '0'],
  ['Ac3 Ci1', '0', '3 Ac', '1 Ci'],
  ['As2', '0', '2 As', '/'],
  ['Cu1', '1 Cu', '0', '0'],
  ['Cu1 Ci1', '1 Cu', '0', '1 Ci'],
  ['Cu2', '2 Cu', '0', '0'],
  ['Cu2 Ci1', '2 Cu', '0', '1 Ci'],
  ['Cu2 Ac3', '2 Cu', '3 Ac', '0'],
  ['Cu2 Ac3 Ci1', '2 Cu', '3 Ac', '1 Ci'],
  ['Cu2 As2', '2 Cu', '2 As', '/'],
  ['Cu8 Sc', '8 Cu Sc', '0', '0'],
  ['Cu8 Sc Ac3', '8 Cu Sc', '3 Ac', '0'],
  ['Cu8 Sc Ac3 Ci1', '8 Cu Sc', '3 Ac', '1 Ci'],
  ['Sc5', '5 Sc', '0', '0'],
  ['Sc5 Ac3', '5 Sc', '3 Ac', '0'],
  ['Sc5 As2', '5 Sc', '2 As', '/'],
  ['Sc4', '4 Sc', '0', '0'],
  ['St6', '6 St', '0', '0'],
  ['St7 Ns2', '7 St', '2 Ns', '/'],
  ['Cb3 Cu', '3 Cb Cu', '0', '0'],
  ['Cb9 Cu', '9 Cb Cu', '0', '0'],
  ['Cb9 Cu Ci3', '9 Cb Cu', '0', '3 Ci'],
  ['Cb9 Cu As2', '9 Cb Cu', '2 As', '/'],
  ['Cb9 Cu Sc Ac3', '9 Cb Cu Sc', '3 Ac', '0'],
];

function level(text, [part, code, size]) {
  const [value, ...genera] = text.split(' ');
  const slots = (first) => Object.fromEntries(Array.from({ length: size }, (_, i) => [i, i ? '' : first]));
  // '0' dan '/' : nilai yang juga diisi formulir sendiri saat kode itu dipilih.
  const auto = { 0: ['', '0', 0], '/': ['/', '/', 9] }[value];
  const data = {
    cloud_2: genera.length > 1,
    [code]: value,
    [`N${code}`]: auto ? value : '',
    jenis: slots(auto ? auto[0] : ''),
    jumlah: slots(auto ? auto[1] : ''),
    tinggi_dasar: slots(''),
    arah: slots(auto ? auto[2] : ''),
  };
  genera.forEach((g, i) => { data.jenis[i] = GENUS[g]; });
  if (part === 'rendah') {
    const pair = { 0: '', 1: '' };
    Object.assign(data, { cloud_3: genera.length > 2, tinggi_puncak: pair, sudut: pair, da: pair });
  }
  return data;
}

const buildTemplates = () => [
  { name: 'N0', data: { langit: { cloud_cover_oktas_m: '0' } } },
  ...TEMPLATES.map(([name, ...texts]) => ({
    name, data: Object.fromEntries(LEVELS.map((spec, i) => [spec[0], level(texts[i], spec)])),
  })),
];

async function main() {
  const pool = require('../db');
  const { readData } = require('../services/bmkgsatuTemplates');
  const run = process.argv.includes('--jalankan');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let added = 0;
    for (const { name, data } of buildTemplates()) {
      const { rowCount } = await client.query(
        `INSERT INTO bmkgsatu_templates (owner_id, is_shared, name, data, updated_by_name)
         VALUES (NULL, TRUE, $1, $2, 'Bawaan portal') ON CONFLICT DO NOTHING`,
        [name, JSON.stringify(readData(data))],
      );
      added += rowCount;
      console.log(`${rowCount ? '+ tambah ' : '= sudah ada'} ${name}`);
    }
    await client.query(run ? 'COMMIT' : 'ROLLBACK');
    console.log(run ? `${added} template bersama ditambahkan.` : `Rencana: ${added} template. Jalankan dengan --jalankan untuk menyimpan.`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.code === '42P01' ? 'Tabel belum ada: jalankan migration 042 dulu.' : err.message);
    process.exitCode = 1;
  });
}

module.exports = { buildTemplates };
