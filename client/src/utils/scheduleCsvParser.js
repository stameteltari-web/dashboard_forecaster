/**
 * Parser tabel jadwal dinas dari CSV / tempelan Excel / Google Sheets.
 *
 * Mendukung format sheet "JADWAL DINAS OPERASIONAL" (judul di atas, header `No.,NAMA,,1..31,Jlh…`,
 * baris divisi OBSERVASI/FORECAST, blok tanda tangan) maupun format sederhana `Nama,1,2,…`.
 * - Sel gabungan teks (CUTI TAHUNAN, DINAS LUAR, TUGAS BELAJAR, DINAS POSMET …) diisi-lanjut ke sel kosong sesudahnya.
 * - Sel 2 shift (`OPOS`, `F1F2`, `FM2 F3`, `OP/OS`) dipecah menjadi { code, code2 }.
 * Fungsi murni: tidak memanggil API.
 */

// Teks di sheet → kode shift portal. Teks alias ini juga memicu isi-lanjut sel gabungan.
const TEXT_ALIASES = [
  [/^CUTI(\s+TAHUNAN|\s+BERSALIN|\s+SAKIT|\s+BESAR)?$/, 'CUTI'],
  [/^DINAS\s+LUAR(\s+.*)?$/, 'DL'],
  [/^TUGAS\s+BELAJAR(\s+.*)?$/, 'TB'],
  [/^(DINAS\s+)?POSMET(\s+.*)?$/, 'POSMET'],
];
// Kode lama yang sudah diganti di portal.
const CODE_ALIASES = { 'PD*': 'PD' };

const SKIP_NAMES = /^(observasi|forecast|teknisi|manajemen|keterangan\s*:?|mengetahui,?|no\.?|nama|total|jumlah)$/i;

export function detectDelimiter(text) {
  const firstLines = String(text).split(/\r?\n/).filter((l) => l.trim()).slice(0, 10).join('\n');
  const count = (re) => (firstLines.match(re) || []).length;
  const tabs = count(/\t/g);
  const semis = count(/;/g);
  const commas = count(/,/g);
  if (tabs > 0 && tabs >= semis && tabs >= commas) return '\t';
  if (semis > commas) return ';';
  return ',';
}

/** CSV → array baris (sadar tanda kutip, "" sebagai kutip, baris baru di dalam kutip). */
export function parseCsv(text, delimiter = detectDelimiter(text)) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const src = String(text).replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += ch;
    } else if (ch === '"' && field === '') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(field); field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim()));
}

function findHeader(grid, daysInMonth) {
  for (let r = 0; r < Math.min(grid.length, 30); r++) {
    const dayCols = new Map();
    grid[r].forEach((cell, c) => {
      if (/^\d{1,2}$/.test(cell)) {
        const n = Number(cell);
        if (n >= 1 && n <= daysInMonth && ![...dayCols.values()].includes(n)) dayCols.set(c, n);
      }
    });
    if (dayCols.size >= 3) {
      const firstDayCol = Math.min(...dayCols.keys());
      let nameCol = grid[r].findIndex((c, i) => i < firstDayCol && /^(nama|nama pegawai|pegawai|name)$/i.test(c));
      return { headerRow: r, dayCols, firstDayCol, nameCol };
    }
  }
  return null;
}

/**
 * Memecah isi sel menjadi kode portal.
 * @returns {{ code?: string, code2?: string, alias?: boolean, error?: string }}
 */
export function parseCellValue(raw, codeInfo) {
  const val = String(raw || '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (!val || val === '-' || val === '—') return {};
  for (const [re, code] of TEXT_ALIASES) {
    if (re.test(val)) return { code, alias: true };
  }
  const canon = (c) => {
    const k = CODE_ALIASES[c] || c;
    return codeInfo.byUpper.get(k) || null;
  };
  const single = canon(val);
  if (single) return { code: single };

  // Dua kode dengan pemisah: "FM2 F3", "OP/OS", "OP+OS"
  const parts = val.split(/[\s/+,]+/).filter(Boolean);
  let codes = null;
  if (parts.length === 2) {
    const a = canon(parts[0]);
    const b = canon(parts[1]);
    if (a && b) codes = [a, b];
  } else if (parts.length === 1) {
    // Tanpa pemisah: "OPOS", "F1F2", "OPF2" — pecah greedy, kode terpanjang dulu.
    for (const first of codeInfo.sortedLong) {
      if (!val.startsWith(first.toUpperCase())) continue;
      const rest = canon(val.slice(first.length));
      if (rest) { codes = [codeInfo.byUpper.get(first.toUpperCase()), rest]; break; }
    }
  }
  if (codes) {
    if (codes[0] === codes[1]) return { code: codes[0] };
    if (!codeInfo.workday.has(codes[0]) || !codeInfo.workday.has(codes[1])) {
      return { error: `"${raw}" berisi kode non-dinas; 2 shift hanya untuk shift dinas` };
    }
    return { code: codes[0], code2: codes[1] };
  }
  return { error: `Kode "${raw}" tidak dikenal` };
}

export function buildCodeInfo(shiftCodes) {
  const byUpper = new Map();
  const workday = new Set();
  for (const sc of shiftCodes || []) {
    byUpper.set(String(sc.code).toUpperCase(), sc.code);
    if (sc.counts_as_workday) workday.add(sc.code);
  }
  const sortedLong = [...byUpper.values()].sort((a, b) => b.length - a.length);
  return { byUpper, workday, sortedLong };
}

/**
 * @param {string} text isi CSV atau tempelan
 * @param {number} daysInMonth
 * @param {Array<{code:string, counts_as_workday:boolean}>} shiftCodes
 * @returns {Array<{ name, cells: Record<string,{code,code2?}>, issues: Array<{day, raw, message}> }>}
 */
export function parseScheduleSheet(text, daysInMonth, shiftCodes) {
  const grid = parseCsv(text).filter((r) => r.some((c) => c !== ''));
  if (grid.length === 0) return [];
  const codeInfo = buildCodeInfo(shiftCodes);

  const header = findHeader(grid, daysInMonth);
  let dayCols;
  let startRow;
  let nameColFixed = -1;
  if (header) {
    dayCols = header.dayCols;
    startRow = header.headerRow + 1;
    nameColFixed = header.nameCol;
  } else {
    // Tanpa header: kolom 0 = nama, kolom 1..n = tanggal 1..n
    dayCols = new Map(Array.from({ length: daysInMonth }, (_, i) => [i + 1, i + 1]));
    startRow = 0;
  }
  const firstDayCol = Math.min(...dayCols.keys());
  const orderedCols = [...dayCols.entries()].sort((a, b) => a[1] - b[1]);

  const result = [];
  for (let r = startRow; r < grid.length; r++) {
    const row = grid[r];
    let name = '';
    if (nameColFixed >= 0) name = row[nameColFixed] || '';
    if (!name) {
      // Kolom teks pertama di kiri kolom tanggal yang bukan nomor urut
      for (let c = 0; c < firstDayCol; c++) {
        const v = row[c] || '';
        if (v && !/^\d+\.?$/.test(v)) { name = v; break; }
      }
    }
    name = name.trim();
    if (!name || SKIP_NAMES.test(name)) continue;

    const cells = {};
    const issues = [];
    let fillCode = null;
    let anyCell = false;
    for (const [col, day] of orderedCols) {
      const raw = row[col] || '';
      if (raw === '') {
        if (fillCode) cells[String(day)] = { code: fillCode };
        continue;
      }
      anyCell = true;
      const parsed = parseCellValue(raw, codeInfo);
      if (parsed.error) {
        issues.push({ day, raw, message: parsed.error });
        fillCode = null;
        continue;
      }
      if (!parsed.code) { fillCode = null; continue; }
      cells[String(day)] = parsed.code2 ? { code: parsed.code, code2: parsed.code2 } : { code: parsed.code };
      fillCode = parsed.alias ? parsed.code : null;
    }
    if (!anyCell) continue;
    result.push({ name, cells, issues });
  }
  return result;
}

/** Nama untuk pencocokan: buang gelar setelah koma, tanda *, dan perbaiki "l" yang seharusnya "I" di awal kata. */
export function cleanPersonName(name) {
  return String(name || '')
    .split(',')[0]
    .replace(/\*/g, '')
    .replace(/\bl(?=[sbmrnt][a-z])/g, 'I')
    .trim();
}
