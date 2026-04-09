export function formatIndoDate(val) {
  if (!val || val === '-') return '-';
  const mo = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
  const p = val.split('-');
  return p[2] + ' ' + mo[parseInt(p[1]) - 1] + ' ' + p[0];
}

export function formatDateID(dateObj) {
  const options = { day: 'numeric', month: 'long', year: 'numeric' };
  return dateObj.toLocaleDateString('id-ID', options);
}

export function formatPeriode(tglAwal, tglAkhir) {
  const bulan = ["JANUARI","FEBRUARI","MARET","APRIL","MEI","JUNI","JULI","AGUSTUS","SEPTEMBER","OKTOBER","NOVEMBER","DESEMBER"];
  const a = new Date(tglAwal);
  const b = new Date(tglAkhir);
  const d1 = a.getDate(), m1 = a.getMonth(), y1 = a.getFullYear();
  const d2 = b.getDate(), m2 = b.getMonth(), y2 = b.getFullYear();
  if (m1 === m2 && y1 === y2) return `${d1} - ${d2} ${bulan[m1]} ${y1}`;
  if (y1 === y2) return `${d1} ${bulan[m1]} - ${d2} ${bulan[m2]} ${y1}`;
  return `${d1} ${bulan[m1]} ${y1} - ${d2} ${bulan[m2]} ${y2}`;
}

export function getWITATime() {
  const now = new Date();
  return {
    time: now.toLocaleTimeString('id-ID', { timeZone: 'Asia/Makassar', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }),
    date: now.toLocaleDateString('id-ID', { timeZone: 'Asia/Makassar', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase()
  };
}
