const crypto = require('crypto');
const { PDFDocument, PDFDict, PDFRawStream, PDFRef, PDFName } = require('pdf-lib');

/**
 * Chromium menyimpan logo dan TTD berulang kali, sekali per pemakaian. Gambar yang isinya sama persis disatukan
 * supaya PDF banyak halaman tetap kecil; tampilannya tidak berubah.
 */
async function dedupeImages(buffer) {
  const doc = await PDFDocument.load(buffer, { parseSpeed: Infinity });
  const { context } = doc;
  // Putaran pertama menyatukan masker transparansi, berikutnya gambar yang memakainya.
  for (let round = 0; round < 3; round += 1) {
    const seen = new Map();
    const same = new Map(); // ref ganda → ref yang dipertahankan
    for (const [ref, obj] of context.enumerateIndirectObjects()) {
      if (!(obj instanceof PDFRawStream) || obj.dict.get(PDFName.of('Subtype')) !== PDFName.of('Image')) continue;
      const key = crypto.createHash('sha256').update(obj.dict.toString()).update(obj.contents).digest('hex');
      if (seen.has(key)) same.set(ref, seen.get(key));
      else seen.set(key, ref);
    }
    if (!same.size) break;
    const relink = (dict) => {
      for (const [k, v] of dict.entries()) {
        if (v instanceof PDFRef && same.has(v)) dict.set(k, same.get(v));
        else if (v instanceof PDFDict) relink(v);
      }
    };
    for (const [, obj] of context.enumerateIndirectObjects()) {
      if (obj instanceof PDFDict) relink(obj);
      else if (obj instanceof PDFRawStream) relink(obj.dict);
    }
    for (const ref of same.keys()) context.delete(ref);
  }
  return Buffer.from(await doc.save({ objectsPerTick: Infinity }));
}

module.exports = { dedupeImages };
