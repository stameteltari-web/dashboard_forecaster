/** Isian Met Report → bentuk tampilan di dokumen (templates/met-report.ejs), mengikuti contoh dokumen petugas. */
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function tanggalText(s) {
  const m = String(s || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m && BULAN[m[2] - 1] ? `${Number(m[1])} ${BULAN[m[2] - 1]} ${m[3]}` : s || '-';
}

/** "FEW CB 1400 FT BKN 1600 FT" → satu baris per lapisan; bentuk lain (NSC, teks bebas) ditulis apa adanya. */
function cloudLines(text) {
  const layers = [...text.matchAll(/\s*([A-Z][A-Z/ ]*?)\s+(\d{2,5})\s*FT\b/g)];
  if (!layers.length || layers.map((m) => m[0]).join('').trim() !== text.trim()) return [{ text: text || '-' }];
  return layers.map((m) => ({ name: m[1], height: m[2] }));
}

/** "29.83" → ["29.", "83"], seperti kolom inci pada contoh. */
function inch(value) {
  const m = value.match(/^(\d{2})\.(\d{1,2})$/);
  return m ? [`${m[1]}.`, m[2]] : ['', value || '-'];
}

function docView(f) {
  const vis = f.vis.match(/^(\d+)\s*(KM|M)$/);
  const panjang = [f.windVar, f.vis, f.rvr, f.weather, f.cloud, f.suppl, f.trend].join('').length;
  return {
    ...f,
    tanggalText: tanggalText(f.tanggal),
    windText: f.wind.replace('/', ' / ') || '-',
    windUnit: /\d/.test(f.wind) ? 'KT' : '',
    vis: vis ? { value: vis[1], unit: vis[2] } : { text: f.vis || '-' },
    clouds: cloudLines(f.cloud),
    qnhIn: inch(f.qnhInch),
    qfeIn: inch(f.qfeInch),
    padat: panjang > 250,
  };
}

module.exports = { docView };
