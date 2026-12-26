/** Pembaca .xlsx kecil (pizzip): semua lembar → [{ name, rows }]. Sel = string atau number; tanggal Excel tetap nomor seri. */
const PizZip = require('pizzip');

const MAX_XML_BYTES = 20 * 1024 * 1024;
const MAX_ROWS = 5000;
const MAX_COLS = 200;

const unesc = (s) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&amp;/g, '&');
const attr = (tag, name) => (new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag) || [])[1];
/** Teks <t> di dalam <si>/<is>, tanpa ejaan fonetik (<rPh>). */
const innerText = (xml) => [...xml.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, '').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => unesc(m[1])).join('');

function colIndex(ref) {
  let n = 0;
  for (const ch of ref) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}

function readXlsx(buffer) {
  let zip;
  try {
    zip = new PizZip(buffer);
  } catch {
    throw new Error('Berkas Excel tidak bisa dibuka. Simpan ulang sebagai .xlsx.');
  }
  const read = (name) => {
    const file = zip.file(name);
    if (!file) return '';
    if ((file._data?.uncompressedSize || 0) > MAX_XML_BYTES) throw new Error('Isi berkas Excel terlalu besar.');
    return file.asText();
  };
  const workbook = read('xl/workbook.xml');
  if (!workbook) throw new Error('Berkas ini bukan Excel .xlsx.');
  const date1904 = /<(?:\w+:)?workbookPr[^>]*date1904="(1|true)"/.test(workbook);
  const rels = new Map([...read('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\s[^>]*>/g)].map((m) => [attr(m[0], 'Id'), attr(m[0], 'Target')]));
  const shared = [...read('xl/sharedStrings.xml').matchAll(/<(?:\w+:)?si(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => innerText(m[1]));

  return [...workbook.matchAll(/<(?:\w+:)?sheet\s[^>]*>/g)].map((m) => {
    const target = String(rels.get(attr(m[0], 'r:id')) || '').replace(/^\//, '');
    const xml = target ? read(target.startsWith('xl/') ? target : `xl/${target}`) : '';
    const rows = [];
    for (const r of xml.matchAll(/<(?:\w+:)?row(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
      const y = Number(attr(r[1] || '', 'r')) - 1;
      const row = Number.isInteger(y) && y >= 0 ? y : rows.length;
      if (row >= MAX_ROWS) break;
      while (rows.length <= row) rows.push([]);
      let x = -1;
      for (const c of (r[2] || '').matchAll(/<(?:\w+:)?c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
        const ref = /^[A-Z]+/.exec(attr(c[1] || '', 'r') || '');
        x = ref ? colIndex(ref[0]) : x + 1;
        if (x >= MAX_COLS || !c[2]) continue;
        const type = attr(c[1] || '', 't');
        const v = (/<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(c[2]) || [])[1];
        let value = '';
        if (type === 'inlineStr') value = innerText(c[2]);
        else if (type === 's') value = shared[Number(v)] ?? '';
        else if (type === 'str' || type === 'e' || type === 'd') value = unesc(v || '');
        else if (v !== undefined && v !== '') value = Number(v);
        rows[row][x] = value;
      }
    }
    return { name: unesc(attr(m[0], 'name') || ''), date1904, rows: rows.map((r) => Array.from(r, (v) => v ?? '')) };
  });
}

module.exports = { readXlsx };
