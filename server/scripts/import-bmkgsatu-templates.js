/**
 * Isi template bersama Sinoptik BMKGSatu: jenis awan per CL, CM, dan CH (tabel bmkgsatu_templates, migration 042).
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

// Satu template = satu tingkat, supaya CL, CM, dan CH dipilih sendiri-sendiri di panel.
// Tiap isi 'kode Jenis Jenis…'. '0' = tidak ada awan, '/' = tidak terlihat; nama pilnya jenis pertama + kode.
// Jenis harus termasuk yang diizinkan formulir untuk kode itu (dicek 2026-12-31).
const TEMPLATES = {
  rendah: ['0', '1 Cu', '2 Cu', '2 Cu Sc', '3 Cb', '3 Cb Cu', '4 Sc', '5 Sc', '6 St', '7 St', '7 Cu', '8 Cu Sc', '9 Cb', '9 Cb Cu', '9 Cb Cu Sc', '/'],
  menengah: ['0', '1 As', '2 As', '2 Ns', '3 Ac', '4 Ac', '5 Ac', '6 Ac', '7 Ac', '7 Ac As', '8 Ac', '9 Ac', '/'],
  tinggi: ['0', '1 Ci', '2 Ci', '3 Ci', '4 Ci', '5 Cs', '5 Ci Cs', '6 Cs', '6 Ci Cs', '7 Cs', '8 Cs', '9 Cc', '/'],
};

function nameOf(text, code) {
  const [value, first, ...rest] = text.split(' ');
  return [`${first || code}${value}`, ...rest].join(' ');
}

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
  ...LEVELS.flatMap((spec) => TEMPLATES[spec[0]].map((text) => ({
    name: nameOf(text, spec[1]), data: { [spec[0]]: level(text, spec) },
  }))),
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
