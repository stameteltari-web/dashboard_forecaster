// Teks Siaran Pers: HTML editor → potongan teks, tanggal, dan nomor. Dipakai PDF, DOCX, dan infografis.
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decode(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return code > 31 && code < 0x110000 ? String.fromCodePoint(code) : '';
    }
    return Object.hasOwn(ENTITIES, e.toLowerCase()) ? ENTITIES[e.toLowerCase()] : m;
  });
}

/** HTML editor → baris-baris berisi potongan [{ t, b, i, u }]. <br>, <p>, dan <li> memulai baris baru. */
function htmlToLines(html) {
  const lines = [[]];
  const on = { b: 0, i: 0, u: 0 };
  const newLine = () => { if (lines[lines.length - 1].length) lines.push([]); };
  String(html || '').split(/(<[^>]*>)/).forEach((part) => {
    const tag = /^<(\/?)([a-z0-9]+)/i.exec(part);
    if (tag) {
      const name = tag[2].toLowerCase();
      const key = { b: 'b', strong: 'b', i: 'i', em: 'i', u: 'u' }[name];
      if (key) on[key] = Math.max(0, on[key] + (tag[1] ? -1 : 1));
      else if (['br', 'p', 'li'].includes(name)) newLine();
      return;
    }
    const t = decode(part).replace(/\s+/g, ' ');
    if (t) lines[lines.length - 1].push({ t, b: on.b > 0, i: on.i > 0, u: on.u > 0 });
  });
  return lines.map((runs) => {
    const out = runs.map((r) => ({ ...r }));
    if (out.length) {
      out[0].t = out[0].t.replace(/^\s+/, '');
      out[out.length - 1].t = out[out.length - 1].t.replace(/\s+$/, '');
    }
    return out.filter((r) => r.t);
  }).filter((runs) => runs.length);
}

const plainText = (html) => htmlToLines(html).map((runs) => runs.map((r) => r.t).join('')).join(' ').replace(/\s+/g, ' ').trim();

const parts = (iso) => String(iso || '').slice(0, 10).split('-').map(Number);

function tanggalPanjang(iso) {
  const [y, m, d] = parts(iso);
  return y ? `${String(d).padStart(2, '0')} ${BULAN[m - 1]} ${y}` : '';
}

/** "20 – 24 Desember 2026"; bulan dan tahun pertama ditulis hanya bila berbeda. */
function periodeLabel(mulai, akhir) {
  const [y1, m1, d1] = parts(mulai);
  const [y2, m2, d2] = parts(akhir);
  if (!y1 || !y2) return '';
  if (mulai === akhir) return `${d1} ${BULAN[m1 - 1]} ${y1}`;
  if (y1 !== y2) return `${d1} ${BULAN[m1 - 1]} ${y1} – ${d2} ${BULAN[m2 - 1]} ${y2}`;
  if (m1 !== m2) return `${d1} ${BULAN[m1 - 1]} – ${d2} ${BULAN[m2 - 1]} ${y2}`;
  return `${d1} – ${d2} ${BULAN[m2 - 1]} ${y2}`;
}

const ROMAWI = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI'];

/** Bagian bernomor (I, II, III, …) dalam urutan dokumen. Bagian tanpa isi dilewati. */
function susunBagian(isi) {
  const points = (list) => (Array.isArray(list) ? list : []).map((h) => htmlToLines(h)).filter((l) => l.length);
  const extra = (posisi) => (isi.bagian || []).filter((b) => (b.posisi === 'sebelum' ? 'sebelum' : 'sesudah') === posisi)
    .map((b) => ({ judul: b.judul, gaya: b.gaya === 'butir' ? 'butir' : 'paragraf', poin: points(b.isi) }));
  const pd = points(isi.pdPoin);
  const all = [
    { judul: isi.analisisJudul, gaya: 'paragraf', poin: points(isi.analisis) },
    ...extra('sebelum'),
    { judul: isi.pdJudul, gaya: pd.length > 1 ? 'butir' : 'paragraf', poin: pd },
    ...extra('sesudah'),
    { judul: isi.himbauanJudul, gaya: 'nomor', poin: points((isi.himbauan || []).map((h) => h.html)) },
  ].filter((b) => b.poin.length);
  return all.map((b, i) => ({ ...b, romawi: ROMAWI[i + 1] || String(i + 1) }));
}

module.exports = { htmlToLines, plainText, tanggalPanjang, periodeLabel, susunBagian, ROMAWI, BULAN };
