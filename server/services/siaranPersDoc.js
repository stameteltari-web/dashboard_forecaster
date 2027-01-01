// Dokumen Siaran Pers: PDF (Puppeteer + EJS) dan DOCX (untuk koreksi dan unggah ke e-office) dari data yang sama.
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');
const {
  AlignmentType, Document, HorizontalPositionRelativeFrom, ImageRun, LevelFormat, Packer, Paragraph, TextRun,
  TextWrappingType, VerticalPositionRelativeFrom,
} = require('docx');
const { renderTemplate, KEPALA_STASIUN } = require('./pdfService');
const { tanggalPanjang, periodeLabel, susunBagian } = require('../utils/siaranPersText');

const TEMPLATE_DIR = path.join(__dirname, '..', 'templates');

function readImage(name) {
  const file = path.join(TEMPLATE_DIR, name);
  return fs.existsSync(file) ? fs.readFileSync(file) : null;
}
const dataUri = (name) => {
  const buf = readImage(name);
  return buf ? `data:image/png;base64,${buf.toString('base64')}` : '';
};

/** Data dokumen dari record ter-normalisasi (lihat normalizePayload di routes/siaranPers.js). */
function docData(n) {
  const tte = n.isi.ttdMode === 'tte';
  return {
    jenis: n.jenis,
    judul: n.judul,
    wilayahJudul: n.isi.wilayahJudul,
    periode: periodeLabel(n.periodeMulai, n.periodeAkhir).toUpperCase(),
    nomor: n.nomor || '',
    bagian: susunBagian(n.isi),
    penutup: n.isi.penutup,
    tanggalSurat: tanggalPanjang(n.tglId),
    ttdMode: n.isi.ttdMode,
    // Dokumen TTE memuat nama tanpa gelar dan NIP, seperti contoh dari e-office.
    kepala: tte ? { nama: KEPALA_STASIUN.namaResmi.split(',')[0], nip: '' } : { nama: KEPALA_STASIUN.namaResmi, nip: KEPALA_STASIUN.nip },
  };
}

async function buatPdf(n) {
  const d = docData(n);
  const basah = d.ttdMode === 'basah';
  const html = renderTemplate('siaran-pers', {
    ...d,
    KOP_SURAT_URL: dataUri('kop-surat.png'),
    TTD_URL: basah ? dataUri('kepala-ttd.png') : '',
    CAP_URL: basah ? dataUri('cap-stasiun.png') : '',
  });
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'load', timeout: 30000 });
    return Buffer.from(await page.pdf({ preferCSSPageSize: true, printBackground: true }));
  } finally {
    await browser.close();
  }
}

// ── DOCX ─────────────────────────────────────────────────────────────────────
const FONT = 'Arial';
const INDENT = 510; // twip (± 9 mm), sama dengan jarak angka romawi di PDF

const toRuns = (lines) => lines.flatMap((runs, li) => runs.map((r, ri) => new TextRun({
  text: r.t, bold: r.b, italics: r.i, underline: r.u ? {} : undefined, break: li > 0 && ri === 0 ? 1 : undefined,
})));

function gambarMelayang(name, { width, height, x, y, behind = false }) {
  const data = readImage(name);
  if (!data) return null;
  return new ImageRun({
    type: 'png', data, transformation: { width, height },
    floating: {
      horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: x },
      verticalPosition: y.page !== undefined
        ? { relative: VerticalPositionRelativeFrom.PAGE, offset: y.page }
        : { relative: VerticalPositionRelativeFrom.PARAGRAPH, offset: y.paragraph },
      wrap: { type: behind ? TextWrappingType.NONE : TextWrappingType.TOP_AND_BOTTOM },
      behindDocument: behind,
    },
  });
}

const EMU_MM = 36000;

async function buatDocx(n) {
  const d = docData(n);
  const tengah = (text, opts = {}) => new Paragraph({
    alignment: AlignmentType.CENTER, children: [new TextRun({ text, bold: true, ...opts })],
  });
  const children = [];

  const kop = gambarMelayang('kop-surat.png', { width: 816, height: 128, x: 0, y: { page: 0 } });
  children.push(new Paragraph({ spacing: { after: 200 }, children: kop ? [kop] : [] }));
  children.push(tengah(d.jenis, { underline: {} }), tengah(d.judul));
  if (d.wilayahJudul) children.push(tengah(d.wilayahJudul));
  children.push(tengah(`TANGGAL ${d.periode}`), tengah(`Nomor : ${d.nomor}`), new Paragraph({}));

  d.bagian.forEach((b, bi) => {
    children.push(new Paragraph({
      keepNext: true, indent: { left: INDENT, hanging: INDENT }, tabStops: [{ type: 'left', position: INDENT }],
      children: [new TextRun({ text: `${b.romawi}.\t${b.judul}`, bold: true })],
    }));
    b.poin.forEach((lines) => {
      // Word meregangkan baris sebelum ganti baris pada teks rata kanan-kiri, jadi poin multi-baris dibuat rata kiri.
      const base = { alignment: lines.length > 1 ? AlignmentType.LEFT : AlignmentType.JUSTIFIED, spacing: { after: 60 }, children: toRuns(lines) };
      if (b.gaya === 'nomor') children.push(new Paragraph({ ...base, numbering: { reference: 'nomor', level: 0, instance: bi } }));
      else if (b.gaya === 'butir') children.push(new Paragraph({ ...base, numbering: { reference: 'butir', level: 0 } }));
      else children.push(new Paragraph({ ...base, indent: { left: INDENT } }));
    });
    children.push(new Paragraph({}));
  });

  if (d.penutup) {
    children.push(new Paragraph({ keepNext: true, alignment: AlignmentType.JUSTIFIED, indent: { left: INDENT }, children: [new TextRun(d.penutup)] }));
    children.push(new Paragraph({ keepNext: true }));
  }
  const ttd = (content, keepNext = true) => new Paragraph({ keepNext, indent: { left: 5600 }, children: content });
  children.push(ttd([new TextRun(`Kupang, ${d.tanggalSurat}`)]));
  children.push(ttd([new TextRun(d.ttdMode === 'tte' ? 'Kepala,' : 'Kepala Stasiun')]));
  if (d.ttdMode === 'basah') {
    const tt = gambarMelayang('kepala-ttd.png', { width: 110, height: 83, x: 125 * EMU_MM, y: { paragraph: 0 }, behind: true });
    const cap = gambarMelayang('cap-stasiun.png', { width: 110, height: 110, x: 103 * EMU_MM, y: { paragraph: -3 * EMU_MM }, behind: true });
    children.push(ttd([tt, cap].filter(Boolean)));
  } else children.push(ttd([]));
  children.push(ttd([]), ttd(d.ttdMode === 'tte' ? [new TextRun('${ttd}')] : []), ttd([]), ttd([]));
  children.push(ttd([new TextRun(d.kepala.nama)], Boolean(d.kepala.nip)));
  if (d.kepala.nip) children.push(ttd([new TextRun(`NIP. ${d.kepala.nip}`)], false));

  const level = (format, text) => [{
    level: 0, format, text, alignment: AlignmentType.LEFT,
    style: { paragraph: { indent: { left: INDENT + 400, hanging: 400 } } },
  }];
  const doc = new Document({
    creator: 'Portal Operasional Stasiun Meteorologi El Tari Kupang',
    title: `${d.jenis} ${d.judul}`,
    styles: { default: { document: { run: { font: FONT, size: 24 } } } },
    numbering: {
      config: [
        { reference: 'nomor', levels: level(LevelFormat.DECIMAL, '%1.') },
        { reference: 'butir', levels: level(LevelFormat.BULLET, '•') },
      ],
    },
    sections: [{
      properties: { page: { size: { width: 12240, height: 20160 }, margin: { top: 900, right: 1360, bottom: 900, left: 1248, header: 0, footer: 0 } } },
      children,
    }],
  });
  return Packer.toBuffer(doc);
}

module.exports = { buatPdf, buatDocx, docData };
