/** Pembaca masukan Prakicu Verifikator: JSON prakicu, balasan Gemini, dan tabel curah hujan (CSV/Excel). Fungsi murni. */
const { WILAYAH, PERIODE, CUACA, CUACA_ALIASES } = require('../config/prakicu');
const { parseCh } = require('./prakicuVerification');

const BULAN = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];
const DAY_MS = 86400000;

const norm = (s) => String(s ?? '').toLowerCase().replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/^kabupaten /, 'kab ').trim();
const pad = (n) => String(n).padStart(2, '0');

function isoDate(y, m, d) {
  const t = new Date(Date.UTC(y, m - 1, d));
  if (y < 2000 || y > 2100 || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

/** "2026-11-11", "11/11/2026", "11-11-2026", "Rabu, 11 November 2026" → ISO, selain itu null. */
function parseTanggal(value) {
  const text = String(value ?? '').trim();
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?!\d)/.exec(text);
  if (m) return isoDate(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?!\d)/.exec(text);
  if (m) return isoDate(+m[3], +m[2], +m[1]);
  m = /(\d{1,2})[\s-]+([a-z]{3,9})\.?[\s-]+(\d{4})/i.exec(text);
  if (m) {
    const name = m[2].toLowerCase();
    const i = BULAN.findIndex((b) => b === name || b.slice(0, 3) === name || (b === 'agustus' && name === 'agt'));
    if (i >= 0) return isoDate(+m[3], i + 1, +m[1]);
  }
  return null;
}

const NAME_INDEX = new Map();
for (const w of WILAYAH) for (const n of [w.nama, w.lokasi, ...w.aliases]) NAME_INDEX.set(norm(n), w.id);
for (const w of WILAYAH) if (!/^(Kota|Kabupaten)/.test(w.nama)) NAME_INDEX.set(`kab ${norm(w.nama)}`, w.id);
const findWilayah = (name) => NAME_INDEX.get(norm(name)) || null;

const CUACA_INDEX = new Map([...CUACA.map((c) => [norm(c), c]), ...Object.entries(CUACA_ALIASES).map(([k, v]) => [norm(k), v])]);
const normalizeCuaca = (text) => CUACA_INDEX.get(norm(text)) || null;

/** items [{ lokasi, pagi, siang, malam, dini }] → { data, masalah[] } */
function mapPrakiraan(items) {
  const data = {};
  const masalah = [];
  for (const item of items) {
    const id = findWilayah(item.lokasi);
    if (!id) {
      masalah.push(`Lokasi "${String(item.lokasi ?? '').slice(0, 40)}" tidak dikenal.`);
      continue;
    }
    const nama = WILAYAH.find((w) => w.id === id).lokasi;
    if (data[id]) {
      masalah.push(`${nama} muncul dua kali; yang pertama dipakai.`);
      continue;
    }
    const row = {};
    for (const p of PERIODE) {
      const raw = String(item[p.id] ?? '').trim();
      if (!raw) continue;
      const cuaca = normalizeCuaca(raw);
      if (cuaca) row[p.id] = cuaca;
      else masalah.push(`${nama}, ${p.label}: "${raw.slice(0, 40)}" bukan pilihan cuaca.`);
    }
    data[id] = row;
  }
  return { data, masalah };
}

const PERIODE_KEYS = { pagi: 'Cuaca Pagi', siang: 'Cuaca Siang', malam: 'Cuaca Malam', dini: 'Cuaca Dini Hari' };

/** Isi berkas JSON prakicu → { tgl, forecaster, data, masalah }. */
function parsePrakicuJson(text) {
  let json;
  try {
    json = JSON.parse(String(text).replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('Berkas JSON tidak bisa dibaca. Periksa apakah isinya lengkap.');
  }
  if (!Array.isArray(json?.Prakiraan)) throw new Error('JSON ini tidak memuat daftar "Prakiraan".');
  const cuaca = (v) => (v && typeof v === 'object' ? v.Cuaca : v);
  const items = json.Prakiraan.filter((r) => r && typeof r === 'object').map((r) => ({
    lokasi: r['Ibukota Kabupaten'],
    ...Object.fromEntries(Object.entries(PERIODE_KEYS).map(([id, key]) => [id, cuaca(r[key])])),
  }));
  return { tgl: parseTanggal(json['Tanggal Prakiraan Cuaca']), forecaster: String(json.Forecaster || '').trim(), ...mapPrakiraan(items) };
}

/** Balasan Gemini { tanggal, forecaster, lokasi[] } → bentuk yang sama dengan parsePrakicuJson. */
function parseGeminiPrakicu(json) {
  const items = Array.isArray(json?.lokasi) ? json.lokasi.filter((r) => r && typeof r === 'object') : [];
  if (!items.length) throw new Error('Tabel prakiraan tidak terbaca dari gambar. Coba gambar yang lebih jelas atau isi manual.');
  return {
    tgl: parseTanggal(json.tanggal),
    forecaster: String(json.forecaster || '').trim().slice(0, 128),
    ...mapPrakiraan(items.map((r) => ({ lokasi: r.nama, pagi: r.pagi, siang: r.siang, malam: r.malam, dini: r.dini_hari }))),
  };
}

function detectDelimiter(text) {
  const head = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 10).join('\n');
  const count = (ch) => head.split(ch).length - 1;
  if (count('\t') && count('\t') >= count(';')) return '\t';
  return count(';') ? ';' : ',';
}

function parseCsv(raw) {
  const text = String(raw).replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(text);
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (text[i + 1] === '"') { field += '"'; i += 1; } else quoted = false;
    } else if (ch === '"' && field === '') quoted = true;
    else if (ch === delimiter) { row.push(field); field = ''; } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/** Tanggal pada tabel CH: tanggal lengkap, nomor seri Excel, atau angka 1–31 pada bulan terpilih. */
function parseTanggalCh(value, month, date1904) {
  const text = String(value ?? '').trim();
  if (/^\d{1,2}(\.0+)?$/.test(text)) {
    const [y, m] = month.split('-').map(Number);
    return isoDate(y, m, Number(text));
  }
  if (/^\d{5}(\.\d+)?$/.test(text)) {
    const iso = new Date(Date.UTC(1899, 11, 30) + (Math.floor(Number(text)) + (date1904 ? 1462 : 0)) * DAY_MS).toISOString().slice(0, 10);
    return iso >= '2000-01-01' && iso <= '2100-12-31' ? iso : null;
  }
  return parseTanggal(text);
}

const isEmpty = (v) => String(v ?? '').trim() === '';
const transpose = (grid) => Array.from({ length: Math.max(0, ...grid.map((r) => r.length)) }, (_, x) => grid.map((r) => r[x] ?? ''));

/** Baris dengan nama wilayah terbanyak. */
function findHeader(grid) {
  let best = { index: -1, count: 0 };
  grid.slice(0, 60).forEach((row, index) => {
    const count = new Set(row.map(findWilayah).filter(Boolean)).size;
    if (count > best.count) best = { index, count };
  });
  return best;
}

/**
 * Tabel CH → { nilai[{ tgl, wilayah, isi }], masalah[], kolomAsing[{ nama }], wilayah (jumlah), hari (jumlah) }.
 * Kolom boleh wilayah (baris = tanggal) atau sebaliknya.
 * @param {object} opts month 'YYYY-MM'; penakaran true = tanggal di berkas adalah hari penakaran (kejadian = sehari sebelumnya);
 *   mapping { <nama kolom>: wilayahId | '' ('' = abaikan) }
 */
function parseChGrid(source, { month, penakaran = false, mapping = {}, date1904 = false }) {
  const flipped = transpose(source);
  const [normal, turned] = [findHeader(source), findHeader(flipped)];
  const transposed = turned.count > normal.count;
  const grid = transposed ? flipped : source;
  const header = transposed ? turned : normal;
  if (header.count === 0) throw new Error('Nama kab/kota tidak ditemukan. Baris atau kolom judul harus berisi nama 22 kab/kota; pakai Unduh Template sebagai contoh.');

  const body = grid.slice(header.index + 1);
  const width = Math.max(...grid.map((r) => r.length));
  // Kolom tanggal = kolom dengan tanggal terbanyak di antara kolom yang bukan wilayah.
  let dateCol = -1;
  let dateCount = 0;
  for (let x = 0; x < width; x += 1) {
    if (findWilayah(grid[header.index][x])) continue;
    const count = body.filter((r) => parseTanggalCh(r[x], month, date1904)).length;
    if (count > dateCount) { dateCol = x; dateCount = count; }
  }
  if (dateCol < 0) throw new Error('Tanggal tidak ditemukan. Isi kolom tanggal dengan 1–31, 2026-11-01, atau 01/11/2026.');

  const posisi = (y, x) => (transposed ? `Kolom ${y + 1}` : `Baris ${y + 1}`) + (x === undefined ? '' : `, ${String(grid[header.index][x]).trim()}`);
  const masalah = [];
  const kolomAsing = [];
  const columns = [];
  // "Kupang" saja berarti Kabupaten bila Kota Kupang ditulis terpisah, dan Kota bila Oelamasi/Kab. Kupang ditulis terpisah.
  const names = grid[header.index].map(norm);
  const punyaKota = names.includes('kota kupang') || names.includes('kodya kupang');
  const punyaKab = names.includes('oelamasi') || names.includes('kab kupang');
  grid[header.index].forEach((cell, x) => {
    const nama = String(cell ?? '').trim();
    if (x === dateCol || !nama) return;
    let id = Object.prototype.hasOwnProperty.call(mapping, nama) ? mapping[nama] : findWilayah(nama);
    if (names[x] === 'kupang' && !Object.prototype.hasOwnProperty.call(mapping, nama)) {
      id = punyaKota === punyaKab ? null : (punyaKota ? 'kab-kupang' : 'kota-kupang');
    }
    if (id === '') return;
    if (!id || !WILAYAH.some((w) => w.id === id)) {
      if (body.some((r) => !isEmpty(r[x]))) kolomAsing.push({ nama });
      return;
    }
    if (columns.some((c) => c.id === id)) {
      masalah.push(`${transposed ? 'Baris' : 'Kolom'} "${nama}" berisi wilayah yang sama dengan ${transposed ? 'baris' : 'kolom'} lain, jadi dilewati.`);
      return;
    }
    columns.push({ x, id });
  });

  const nilai = [];
  const seen = new Set();
  body.forEach((row, i) => {
    const y = header.index + 1 + i;
    if (columns.every((c) => isEmpty(row[c.x]))) return;
    const tanggal = parseTanggalCh(row[dateCol], month, date1904);
    if (!tanggal) {
      // Baris jumlah, rata-rata, atau catatan di bawah tabel.
      masalah.push(`${posisi(y)}: "${String(row[dateCol] ?? '').trim().slice(0, 30)}" bukan tanggal, jadi dilewati.`);
      return;
    }
    if (seen.has(tanggal)) {
      masalah.push(`${posisi(y)}: tanggal ${tanggal} muncul dua kali; yang pertama dipakai.`);
      return;
    }
    seen.add(tanggal);
    const tgl = penakaran ? addDays(tanggal, -1) : tanggal;
    for (const c of columns) {
      const ch = parseCh(row[c.x]);
      if (ch.kosong) continue;
      if (ch.error) masalah.push(`${posisi(y, c.x)}: "${String(row[c.x]).trim().slice(0, 30)}" ${ch.error}.`);
      else nilai.push({ tgl, wilayah: c.id, isi: ch.kode ?? String(ch.mm) });
    }
  });
  return { nilai, masalah, kolomAsing, wilayah: columns.length, hari: new Set(nilai.map((v) => v.tgl)).size };
}

module.exports = { parseTanggal, findWilayah, normalizeCuaca, parsePrakicuJson, parseGeminiPrakicu, parseCsv, parseChGrid, addDays };
