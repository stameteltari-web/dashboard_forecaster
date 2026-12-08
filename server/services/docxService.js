const fs = require('fs');
const path = require('path');
const axios = require('axios');
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  AlignmentType,
  ImageRun,
  PageBreak,
  PageOrientation,
} = require('docx');

const TEMPLATE_DIR = path.join(__dirname, '..', 'templates');

function detectImageType(buf) {
  if (!buf || buf.length < 12) return null;
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  // GIF: 47 49 46
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return 'gif';
  // BMP: 42 4D
  if (buf[0] === 0x42 && buf[1] === 0x4d) return 'bmp';
  return null;
}

function getImageDimensions(buf, type) {
  try {
    if (type === 'png' && buf.length >= 24) {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
    if (type === 'gif' && buf.length >= 10) {
      return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
    }
    if (type === 'jpg') {
      let i = 2;
      while (i < buf.length - 9) {
        if (buf[i] !== 0xff) {
          i += 1;
          continue;
        }
        // Skip fill 0xFF bytes
        while (i < buf.length - 1 && buf[i + 1] === 0xff) {
          i += 1;
        }
        if (i >= buf.length - 9) break;
        const marker = buf[i + 1];
        // Standalone markers without length
        if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
          i += 2;
          continue;
        }
        // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
        if (
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf)
        ) {
          const height = buf.readUInt16BE(i + 5);
          const width = buf.readUInt16BE(i + 7);
          if (width > 0 && height > 0) return { width, height };
        }
        const len = buf.readUInt16BE(i + 2);
        if (len < 2) break;
        i += 2 + len;
      }
    }
  } catch {
    // fallback
  }
  return { width: 1000, height: 700 };
}

function fitDimensions(origW, origH, maxW, maxH) {
  const w = origW || maxW;
  const h = origH || maxH;
  const ratio = Math.min(maxW / w, maxH / h);
  return {
    width: Math.max(1, Math.round(w * ratio)),
    height: Math.max(1, Math.round(h * ratio)),
  };
}

function loadTemplateImageBuffer(filename) {
  const fullPath = path.join(TEMPLATE_DIR, filename);
  if (!fs.existsSync(fullPath)) return null;
  return fs.readFileSync(fullPath);
}

async function resolveImageBuffer(src) {
  if (!src) return null;
  if (src.startsWith('data:')) {
    const idx = src.indexOf('base64,');
    if (idx !== -1) {
      return Buffer.from(src.slice(idx + 7), 'base64');
    }
    return null;
  }
  if (src.startsWith('/uploads/')) {
    const rel = src.replace(/^\/+/, '');
    const fullPath = path.join(__dirname, '..', rel);
    if (fs.existsSync(fullPath)) return fs.readFileSync(fullPath);
    return null;
  }
  if (src.startsWith('http://') || src.startsWith('https://')) {
    try {
      const response = await axios.get(src, {
        responseType: 'arraybuffer',
        timeout: 15000,
        maxRedirects: 5,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
      });
      return Buffer.from(response.data);
    } catch {
      return null;
    }
  }
  // Relative local path
  const rel = src.replace(/^\/+/, '');
  const fullPath = path.join(__dirname, '..', rel);
  if (fs.existsSync(fullPath)) return fs.readFileSync(fullPath);
  return null;
}

function makeImageRun(buf, maxW, maxH) {
  const type = detectImageType(buf);
  if (!type) return null;
  const dims = getImageDimensions(buf, type);
  const fitted = fitDimensions(dims.width, dims.height, maxW, maxH);
  return new ImageRun({
    type,
    data: buf,
    transformation: fitted,
  });
}

function buildKopHeaderParagraphs(kopBuf) {
  const paragraphs = [];
  if (kopBuf) {
    const run = makeImageRun(kopBuf, 680, 110);
    if (run) {
      paragraphs.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 60 },
          children: [run],
        })
      );
    }
  }
  paragraphs.push(
    new Paragraph({
      spacing: { after: 180 },
      border: {
        bottom: { color: '000000', space: 1, style: BorderStyle.SINGLE, size: 18 },
      },
      children: [],
    })
  );
  return paragraphs;
}

function buildMetLinesParagraphs(text) {
  const lines = String(text || '-')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const effective = lines.length > 0 ? lines : ['-'];
  return effective.map(
    (line) =>
      new Paragraph({
        spacing: { after: 80, line: 340 },
        indent: { left: 360, hanging: 360 },
        children: [
          new TextRun({
            text: line,
            font: 'Arial',
            size: 20, // 10pt
          }),
        ],
      })
  );
}

const NO_BORDERS = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
};

async function generateFlightDocDocxBuffer(payload) {
  const kopBuf = loadTemplateImageBuffer('kop-surat.png');
  const capBuf = loadTemplateImageBuffer('cap-stasiun.png');
  const [shiftLeaderTtdBuf, forecasterTtdBuf] = await Promise.all([
    resolveImageBuffer(payload.SHIFT_LEADER_TTD_URL),
    resolveImageBuffer(payload.FORECASTER_TTD_URL),
  ]);

  const rawAssets = Array.isArray(payload.ASSETS) ? payload.ASSETS : [];
  const resolvedAssets = await Promise.all(
    rawAssets.map(async (asset) => {
      const buf = await resolveImageBuffer(asset.base64 || asset.cachedUrl || asset.url);
      return {
        key: asset.key,
        label: asset.label,
        url: asset.url,
        buf,
      };
    })
  );

  // --- SECTION 1: PORTRAIT (Pages 1-5) ---
  const metaRows = [
    ['FLIGHT NUMBER', payload.FLIGHT_NUMBER || '-'],
    ['DATE', payload.DATE_FORMATTED || '-'],
    ['ROUTE FROM', payload.ROUTE_FROM || '-'],
    ['VALID FOR DEPARTURE BETWEEN', payload.VALID_DEPARTURE || '-'],
    ['FOR ARRIVAL BETWEEN', payload.VALID_ARRIVAL || '-'],
  ].map(
    ([label, value]) =>
      new TableRow({
        children: [
          new TableCell({
            width: { size: 35, type: WidthType.PERCENTAGE },
            borders: NO_BORDERS,
            margins: { top: 80, bottom: 80, left: 80, right: 80 },
            children: [
              new Paragraph({
                children: [new TextRun({ text: label, bold: true, font: 'Arial', size: 21 })],
              }),
            ],
          }),
          new TableCell({
            width: { size: 65, type: WidthType.PERCENTAGE },
            borders: NO_BORDERS,
            margins: { top: 80, bottom: 80, left: 80, right: 80 },
            children: [
              new Paragraph({
                children: [new TextRun({ text: String(value), font: 'Arial', size: 21 })],
              }),
            ],
          }),
        ],
      })
  );

  function buildTtdCell(roleTitle, ttdBuf, personName, showCap = true) {
    const imgRuns = [];
    if (ttdBuf) {
      const r = makeImageRun(ttdBuf, 140, 68);
      if (r) imgRuns.push(r);
    }
    if (showCap && capBuf) {
      const c = makeImageRun(capBuf, 68, 68);
      if (c) {
        if (imgRuns.length > 0) imgRuns.push(new TextRun({ text: '  ' }));
        imgRuns.push(c);
      }
    }

    return new TableCell({
      width: { size: 50, type: WidthType.PERCENTAGE },
      borders: NO_BORDERS,
      margins: { top: 120, bottom: 120, left: 100, right: 100 },
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 100 },
          children: [new TextRun({ text: roleTitle, bold: true, font: 'Arial', size: 21 })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 100 },
          children: imgRuns.length > 0 ? imgRuns : [new TextRun({ text: ' ', size: 24 })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: personName || '-', bold: true, font: 'Arial', size: 21 })],
        }),
      ],
    });
  }

  const portraitChildren = [
    // PAGE 1: COVER
    ...buildKopHeaderParagraphs(kopBuf),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 140, after: 280 },
      children: [
        new TextRun({
          text: 'METEOROLOGICAL CONDITION EN-ROUTE AND AT AERODROMES',
          bold: true,
          font: 'Arial',
          size: 27, // 13.5pt
        }),
      ],
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: NO_BORDERS,
      rows: metaRows,
    }),
    new Paragraph({ spacing: { before: 360, after: 120 }, children: [] }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: NO_BORDERS,
      rows: [
        new TableRow({
          children: [
            buildTtdCell('SHIFT LEADER ON DUTY', shiftLeaderTtdBuf, payload.SHIFT_LEADER, true),
            buildTtdCell('FORECASTER ON DUTY', forecasterTtdBuf, payload.FORECASTER, false),
          ],
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 480 },
      children: [
        new TextRun({
          text: 'THE STANDART OF TIME USED TROUGHOUT THIS REPORT IS UTC',
          bold: true,
          font: 'Arial',
          size: 20,
        }),
      ],
    }),

    // PAGE 2: TAF BARAT
    new Paragraph({ children: [new PageBreak()] }),
    ...buildKopHeaderParagraphs(kopBuf),
    new Paragraph({
      spacing: { after: 140 },
      children: [
        new TextRun({
          text: 'TERMINAL AERODROME FORECAST BARAT (WEST TAF)',
          bold: true,
          font: 'Arial',
          size: 23,
        }),
      ],
    }),
    ...buildMetLinesParagraphs(payload.TAF_BARAT),

    // PAGE 3: TAF TIMUR
    new Paragraph({ children: [new PageBreak()] }),
    ...buildKopHeaderParagraphs(kopBuf),
    new Paragraph({
      spacing: { after: 140 },
      children: [
        new TextRun({
          text: 'TERMINAL AERODROME FORECAST TIMUR (EAST TAF)',
          bold: true,
          font: 'Arial',
          size: 23,
        }),
      ],
    }),
    ...buildMetLinesParagraphs(payload.TAF_TIMUR),

    // PAGE 4: METAR BARAT & TIMUR
    new Paragraph({ children: [new PageBreak()] }),
    ...buildKopHeaderParagraphs(kopBuf),
    new Paragraph({
      spacing: { after: 140 },
      children: [
        new TextRun({
          text: 'METAR BARAT (WEST)',
          bold: true,
          font: 'Arial',
          size: 23,
        }),
      ],
    }),
    ...buildMetLinesParagraphs(payload.METAR_BARAT),
    new Paragraph({
      spacing: { before: 200, after: 140 },
      children: [
        new TextRun({
          text: 'METAR TIMUR (EAST)',
          bold: true,
          font: 'Arial',
          size: 22,
        }),
      ],
    }),
    ...buildMetLinesParagraphs(payload.METAR_TIMUR),

    // PAGE 5: SIGMET
    new Paragraph({ children: [new PageBreak()] }),
    ...buildKopHeaderParagraphs(kopBuf),
    new Paragraph({
      spacing: { after: 140 },
      children: [
        new TextRun({
          text: 'SIGMET',
          bold: true,
          font: 'Arial',
          size: 23,
        }),
      ],
    }),
    ...buildMetLinesParagraphs(payload.SIGMET),
  ];

  // --- SECTION 2: LANDSCAPE CHARTS (Pages 6-18) ---
  const landscapeChildren = [];
  resolvedAssets.forEach((asset, idx) => {
    if (idx > 0) {
      landscapeChildren.push(new Paragraph({ children: [new PageBreak()] }));
    }
    const run = asset.buf ? makeImageRun(asset.buf, 960, 680) : null;
    if (run) {
      landscapeChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [run],
        })
      );
    } else {
      landscapeChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 1200 },
          children: [
            new TextRun({ text: `${asset.label || 'ASSET'}\n`, bold: true, font: 'Arial', size: 24 }),
            new TextRun({
              text: `Gambar tidak tersedia atau format tidak didukung: ${asset.url || '-'}`,
              font: 'Arial',
              size: 20,
              color: '64748B',
            }),
          ],
        })
      );
    }
  });

  const sections = [
    {
      properties: {
        page: {
          size: {
            width: 12240, // 8.5 in (Letter)
            height: 15840, // 11 in
            orientation: PageOrientation.PORTRAIT,
          },
          margin: { top: 560, right: 790, bottom: 560, left: 790 },
        },
      },
      children: portraitChildren,
    },
  ];

  if (landscapeChildren.length > 0) {
    sections.push({
      properties: {
        page: {
          size: {
            width: 12240, // docx v9 swaps width & height when orientation is LANDSCAPE
            height: 15840,
            orientation: PageOrientation.LANDSCAPE,
          },
          margin: { top: 360, right: 360, bottom: 360, left: 360 },
        },
      },
      children: landscapeChildren,
    });
  }

  const doc = new Document({ sections });
  return Packer.toBuffer(doc);
}

module.exports = {
  generateFlightDocDocxBuffer,
};
