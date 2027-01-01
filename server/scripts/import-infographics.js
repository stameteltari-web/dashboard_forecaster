/**
 * Impor slide infografis EJS dari server/templates/infographics/<form>/ ke tabel infographic_templates.
 *
 * Aplikasi membaca slide dari DATABASE, bukan dari folder template. Skrip ini dipakai untuk
 * database baru / komputer lain yang belum punya slide KV Harian, Mingguan, Bandara, Lewotobi, dan Siaran Pers.
 *
 * Penggunaan (di folder server/, atau: docker compose exec portal_backend node scripts/import-infographics.js):
 *   node scripts/import-infographics.js              → tampilkan rencana saja (tidak menulis apa pun)
 *   node scripts/import-infographics.js --jalankan   → masukkan slide yang belum ada (status AKTIF)
 *   ... --jalankan --nonaktif                        → masukkan sebagai NONAKTIF (aktifkan dari Admin → Infografis)
 *   ... --jalankan --perbarui                        → slide bernama sama: isi EJS & dummy diganti dari file
 *                                                      (status aktif & urutan tidak diubah);
 *                                                      slide yang punya editan dari editor visual dilewati
 *   ... --jalankan --perbarui --timpa                → slide dengan editan visual ikut ditimpa
 *   ... --form=harian                                → hanya satu form (harian | mingguan | bandara | lewotobi | siaran-pers)
 *
 * Aman dijalankan ulang: slide yang namanya sudah ada untuk form itu dilewati (kecuali --perbarui).
 * Tidak menghapus slide apa pun. Semua perubahan dalam satu transaksi.
 */
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env'), quiet: true });
const { Pool } = require('pg');
const { getInfographicFormById } = require('../config/infographicForms');
const groupSvc = require('../services/infographicGroupService');
const versionSvc = require('../services/infographicVersionService');

const TEMPLATE_DIR = path.join(__dirname, '..', 'templates', 'infographics');

// Urutan = urutan tampil. Nama sama dengan yang dipakai di database lokal pengembangan.
// Kolom ketiga (opsional) = nama grup; tanpa itu slide masuk grup bawaan.
const SLIDES = {
  harian: [
    ['01-cover.ejs', 'PD3 KV - Cover'],
    ['02-wilayah-pd3.ejs', 'PD3 KV - Wilayah PD3'],
    ['03-berita-atmosfer-1.ejs', 'PD3 KV - Berita Atmosfer 1'],
    ['03-berita-atmosfer-2.ejs', 'PD3 KV - Berita Atmosfer 2'],
    ['03-berita-atmosfer-3.ejs', 'PD3 KV - Berita Atmosfer 3'],
    ['03-berita-atmosfer-4.ejs', 'PD3 KV - Berita Atmosfer 4'],
    ['03-berita-atmosfer-5.ejs', 'PD3 KV - Berita Atmosfer 5'],
    ['04-himbauan.ejs', 'PD3 KV - Himbauan'],
    ['05-contact-person.ejs', 'PD3 KV - Contact Person'],
    ['10-ringkasan-1-halaman.ejs', 'PD3 KV - Ringkasan 1 Halaman'],
    ['11-peta-harian-1.ejs', 'PD3 KV - Peta Hari 1'],
    ['11-peta-harian-2.ejs', 'PD3 KV - Peta Hari 2'],
    ['11-peta-harian-3.ejs', 'PD3 KV - Peta Hari 3'],
    // Satu gambar per grup, supaya hanya satu desain yang diunduh/dikirim.
    ['12-lengkap-3-peta.ejs', 'PD3 KV - Lengkap 3 Peta', 'Lengkap 3 Peta'],
    ['13-lengkap-peta-besar.ejs', 'PD3 KV - Lengkap Peta Besar', 'Lengkap Peta Besar'],
    ['14-lengkap-peta-atas.ejs', 'PD3 KV - Lengkap Peta Atas', 'Lengkap Peta Atas'],
  ],
  mingguan: [
    ['01-cover.ejs', 'PMG KV - Cover'],
    ['02-dinamika-1.ejs', 'PMG KV - Dinamika 1'],
    ['02-dinamika-2.ejs', 'PMG KV - Dinamika 2'],
    ['02-dinamika-3.ejs', 'PMG KV - Dinamika 3'],
    ['02-dinamika-4.ejs', 'PMG KV - Dinamika 4'],
    ['02-dinamika-5.ejs', 'PMG KV - Dinamika 5'],
    ['03-prospek-periode-1.ejs', 'PMG KV - Prospek Periode I'],
    ['04-prospek-periode-2.ejs', 'PMG KV - Prospek Periode II'],
    ['05-peringatan-dini.ejs', 'PMG KV - Peringatan Dini'],
    ['06-contact-person.ejs', 'PMG KV - Contact Person'],
  ],
  bandara: [
    ['01-prakiraan-cuaca.ejs', 'PBU KV - Prakiraan Cuaca'],
    ['02-contact-person.ejs', 'PBU KV - Contact Person'],
  ],
  lewotobi: [
    ['01-info-cuaca.ejs', 'LWT KV - Info Cuaca'],
  ],
  'siaran-pers': [
    ['01-cover.ejs', 'SP KV - Cover'],
    ['02-analisis.ejs', 'SP KV - Analisis'],
    ['03-peringatan-dini.ejs', 'SP KV - Peringatan Dini'],
    ['04-informasi-lainnya.ejs', 'SP KV - Informasi Lainnya'],
    ['05-himbauan.ejs', 'SP KV - Himbauan'],
    ['06-glosarium.ejs', 'SP KV - Glosarium'],
    ['koran-1-depan.ejs', 'SP Koran - Halaman Depan', 'Koran'],
    ['koran-2-analisis.ejs', 'SP Koran - Analisis', 'Koran'],
    ['koran-3-peringatan-dini.ejs', 'SP Koran - Peringatan Dini', 'Koran'],
    ['koran-4-himbauan.ejs', 'SP Koran - Himbauan', 'Koran'],
  ],
};

function parseArgs(argv) {
  const opts = { run: false, active: true, update: false, overwriteVisual: false, forms: Object.keys(SLIDES) };
  for (const arg of argv) {
    if (arg === '--jalankan') opts.run = true;
    else if (arg === '--nonaktif') opts.active = false;
    else if (arg === '--perbarui') opts.update = true;
    else if (arg === '--timpa') opts.overwriteVisual = true;
    else if (arg.startsWith('--form=')) {
      const form = arg.slice(7);
      if (!SLIDES[form]) throw new Error(`Form tidak dikenal: ${form} (pilih: ${Object.keys(SLIDES).join(', ')})`);
      opts.forms = [form];
    } else {
      throw new Error(`Argumen tidak dikenal: ${arg}`);
    }
  }
  return opts;
}

/** Id grup bernama `name`; dibuat bila belum ada. Grup bawaan dibuat dulu supaya tetap menjadi pilihan pertama. */
async function ensureGroup(client, formId, name) {
  await groupSvc.ensureDefaultGroup(formId, client);
  const { rows } = await client.query(
    `INSERT INTO infographic_groups (form_id, name, kind, sort_order)
     VALUES ($1::varchar, $2, 'normal', (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM infographic_groups WHERE form_id = $1::varchar))
     ON CONFLICT (form_id, name) DO UPDATE SET updated_at = infographic_groups.updated_at RETURNING id`,
    [formId, name]
  );
  return rows[0].id;
}

async function importInfographics(client, opts) {
  const summary = [];
  for (const formId of opts.forms) {
    const sample = getInfographicFormById(formId)?.sampleData || {};
    const existing = (await client.query(
      'SELECT * FROM infographic_templates WHERE form_id = $1',
      [formId]
    )).rows;
    const byName = new Map(existing.map((r) => [r.slide_name, r]));
    const maxOrder = (await client.query(
      'SELECT COALESCE(MAX(slide_order), 0) AS m FROM infographic_templates WHERE form_id = $1',
      [formId]
    )).rows[0].m;
    let nextOrder = Number(maxOrder) + 1;

    const groupsReady = await groupSvc.isReady();
    for (const [file, name, groupName] of SLIDES[formId]) {
      const filePath = path.join(TEMPLATE_DIR, formId, file);
      if (!fs.existsSync(filePath)) {
        summary.push({ form: formId, slide: name, aksi: 'FILE TIDAK ADA' });
        continue;
      }
      const content = fs.readFileSync(filePath, 'utf8');
      const current = byName.get(name);
      const existingId = current?.id;

      if (existingId) {
        if (opts.update && !opts.overwriteVisual && /id="style-visual"|class="visual-layer"|var VE_ISI = /.test(current.ejs_content)) {
          summary.push({ form: formId, slide: name, aksi: 'ada editan visual, dilewati (--timpa untuk menimpa)', id: existingId });
        } else if (opts.update) {
          if (opts.run) {
            const { rows } = await client.query(
              `UPDATE infographic_templates SET ejs_content = $1, dummy_data_json = $2, updated_at = NOW()
               WHERE id = $3 RETURNING *`,
              [content, JSON.stringify(sample), existingId]
            );
            await versionSvc.recordChange(client, current, rows[0], 'impor', { name: 'Skrip impor' });
          }
          summary.push({ form: formId, slide: name, aksi: 'diperbarui', id: existingId });
        } else {
          summary.push({ form: formId, slide: name, aksi: 'sudah ada, dilewati', id: existingId });
        }
        continue;
      }

      let newId = null;
      if (opts.run) {
        newId = (await client.query(
          `INSERT INTO infographic_templates (form_id, slide_order, slide_name, ejs_content, dummy_data_json, is_active)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
          [formId, nextOrder, name, content, JSON.stringify(sample), opts.active]
        )).rows[0].id;
        if (groupName && groupsReady) {
          await client.query('UPDATE infographic_templates SET group_id = $1 WHERE id = $2', [await ensureGroup(client, formId, groupName), newId]);
        }
      }
      summary.push({
        form: formId, slide: name, ...(groupName ? { grup: groupName } : {}), aksi: opts.active ? 'ditambah (aktif)' : 'ditambah (nonaktif)',
        urutan: nextOrder, id: newId,
      });
      nextOrder += 1;
    }
  }
  return summary;
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
    return;
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const summary = await importInfographics(client, opts);
    if (opts.run) await client.query('COMMIT');
    else await client.query('ROLLBACK');
    console.table(summary);
    if (!opts.run) {
      console.log('Mode rencana: belum ada yang ditulis. Tambahkan --jalankan untuk memasukkan slide.');
    } else {
      console.log('Selesai. Cek di Admin → Infografis (/admin/infographics).');
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Impor gagal, tidak ada perubahan:', err.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
    await require('../db').end(); // dipakai infographicGroupService
  }
}

if (require.main === module) main();

module.exports = { importInfographics, SLIDES };
