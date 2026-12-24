/**
 * Input cepat MET REPORT: sandi singkat (gaya METAR) → penulisan laporan, dan pemeriksaannya.
 * Semua norm*() idempoten: teks yang sudah berbentuk laporan tidak berubah.
 * Istilah & pembulatan: SOP AWOS No. 001/2022 Lampiran III (sama dengan server/utils/metReport.js).
 */

// Kombinasi menurut tabel WX SOP AWOS Lampiran III (karakteristik + fenomena).
const WX_CODE = [
  '(?:MI|BC|PR)FG', '(?:DR|BL)(?:DU|SA|SN)', 'FZ(?:FG|(?:DZ|RA|UP)+)', '(?:SH|TS)(?:RA|SN|PL|GR|GS|UP)+',
  '(?:DZ|RA|SN|SG|IC|PL|GR|GS|UP)+', 'TS|SH|FG|BR|SA|DU|HZ|FU|VA|PO|SQ|FC|DS|SS',
].join('|');
const WX_RE = new RegExp(`^([+-]?)(VC)?(${WX_CODE})$`);
const PRECIP_RE = /(DZ|RA|SN|SG|IC|PL|GR|GS|UP)/;
const INTEN = new Set(['FBL', 'MOD', 'HVY']);
const pad2 = (n) => String(n).padStart(2, '0');
const squeeze = (s) => String(s ?? '').toUpperCase().replace(/\s+/g, ' ').trim();
// Di bawah 3 km ditulis dalam M (permintaan pengguna).
const distance = (m) => (m >= 9999 ? '10 KM' : m >= 3000 && m % 1000 === 0 ? `${m / 1000} KM` : `${m} M`);

/** "0600" / "6.00" / "06:00" → "06.00" */
export function normTime(v) {
  const m = squeeze(v).match(/^(\d{1,2})[.:]?(\d{2})Z?$/);
  return m ? `${pad2(m[1])}.${m[2]}` : squeeze(v);
}

/** "280V350" / "280 350" → "280/ AND 350/" */
export function normWindVar(v) {
  const m = squeeze(v).match(/^(?:VRB BTN )?(\d{3})\/?\s*(?:V|AND|-|\s)\s*(\d{3})\/?$/);
  return m ? `${m[1]}/ AND ${m[2]}/` : squeeze(v);
}

/** "32018G32KT 280V350" → { wind: '320/18', windMax: '32', windVar: '280/ AND 350/' }; bagian yang tidak ditulis = undefined. */
export function splitWind(v) {
  let s = squeeze(v);
  const out = {};
  const vr = s.match(/\s(\d{3}V\d{3})$/);
  if (vr) { out.windVar = normWindVar(vr[1]); s = s.slice(0, vr.index); }
  if (/^(CALM|0{5}(KT)?|0{3}\/0{1,2}( ?KT)?)$/.test(s)) return { ...out, wind: 'CALM' };
  const m = s.match(/^(\d{3}|VRB)\s*\/?\s*(P|ABV )?(\d{1,3})(?:\s*G(\d{2,3}))?\s*(?:KT)?$/);
  if (!m || (/^\d{4}$/.test(s))) return { ...out, wind: s };
  if (m[4]) out.windMax = m[4];
  return { ...out, wind: `${m[1]}/${m[2] ? `ABV ${Number(m[3])}` : pad2(Number(m[3]))}` };
}

const oneVis = (s) => {
  let m = s.match(/^(\d{1,2})\s*(?:KM)?$/);
  if (m) return distance(Number(m[1]) * 1000 || 0);
  m = s.match(/^(\d{3,5})\s*M?$/);
  return m ? distance(Number(m[1])) : null;
};
/** "9999"/"10" → "10 KM", "4" → "4 KM", "2" → "2000 M", "4500" → "4500 M", "4000 1200SW" → "4 KM 1200 M TO SW" */
export function normVis(v) {
  const s = squeeze(v);
  const d = s.match(/^(\d{1,5}(?: ?K?M)?) (\d{3,4}) ?(?:M ?)?(?:TO )?(N|NE|E|SE|S|SW|W|NW)$/);
  if (d) return `${oneVis(d[1]) ?? d[1]} ${oneVis(d[2])} TO ${d[3]}`;
  return oneVis(s) ?? s;
}

/** Kelipatan pelaporan jarak pandang (SOP: 50 m sampai 800, 100 m sampai 5.000, 1 km sampai 9.999). */
const visGrid = (m) => (m < 800 ? 50 : m < 5000 ? 100 : 1000);
const roundVis = (m) => Math.floor(m / visGrid(m)) * visGrid(m);
/** Tombol +/-: hasil dibulatkan ke bawah menurut SOP. null = langkah itu tidak berlaku pada nilai sekarang. */
export function stepVis(v, delta) {
  const s = normVis(v);
  const cur = visMeters(s);
  if (cur == null) return null;
  const next = roundVis(Math.min(10000, cur + delta));
  const moved = (next - cur) * Math.sign(delta);
  if (next < 50 || moved <= 0 || moved > Math.abs(delta)) return null;
  const min = s.match(/ (\d+ K?M TO \w+)$/);
  return `${distance(next)}${min ? ` ${min[1]}` : ''}`;
}

/** "+TSRA" → "HVY TSRA", "-RA BR" → "FBL RA BR", "RA" → "MOD RA" */
export function normWeather(v) {
  const parts = squeeze(v).split(' ').filter(Boolean);
  return parts.map((t, i) => {
    const m = t.match(WX_RE);
    if (!m || INTEN.has(parts[i - 1])) return t;
    if (m[1] === '+') return `HVY ${m[2] || ''}${m[3]}`;
    if (m[1] === '-') return `FBL ${m[2] || ''}${m[3]}`;
    return !m[2] && PRECIP_RE.test(m[3]) ? `MOD ${m[3]}` : t;
  }).join(' ');
}

/** "FEW012CB BKN015" → "FEW CB 1200 FT BKN 1500 FT"; "SCT 1700" → "SCT 1700 FT" */
export function normCloud(v) {
  return squeeze(v)
    .replace(/\b(FEW|SCT|BKN|OVC)\s?(\d{3})\s?(CB|TCU)?(?=\s|$)/g, (_, a, h, c) => [a, c, `${Number(h) * 100} FT`].filter(Boolean).join(' '))
    .replace(/\bVV\s?(\d{3})(?=\s|$)/g, (_, h) => `VER VIS ${Number(h) * 100} FT`)
    .replace(/\b(FEW|SCT|BKN|OVC)( CB| TCU)?\s?(\d{4,5})\s?(?:FT)?(?=\s|$)/g, '$1$2 $3 FT');
}

export const EMPTY_LAYER = { amt: '', h: '', type: '' };
/** Tinggi yang diketik: 1–3 digit = ratusan kaki ("017" → 1700), 4–5 digit = kaki. */
export const layerFeet = (h) => (/^\d{1,5}$/.test(h) && Number(h) > 0 ? Number(h) * (h.length <= 3 ? 100 : 1) : null);
const layerBlank = (l) => !l.amt && !l.h && !l.type;
/** Lapisan awan → penulisan laporan; tanpa lapisan = NSC. */
export function cloudFromLayers(layers) {
  return (layers || []).map((l) => {
    if (l.amt === 'NCD') return 'NCD';
    const ft = layerFeet(l.h);
    if (!l.amt || !ft) return '';
    return l.amt === 'VV' ? `VER VIS ${ft} FT` : [l.amt, l.type, `${ft} FT`].filter(Boolean).join(' ');
  }).filter(Boolean).join(' ') || 'NSC';
}
/** Sandi METAR atau penulisan laporan → lapisan. */
export function layersFromCloud(text) {
  const s = normCloud(text);
  const out = [...s.matchAll(/(FEW|SCT|BKN|OVC|VER VIS)(?: (CB|TCU))? (\d+) FT|\bNCD\b/g)].map((m) => {
    if (!m[1]) return { ...EMPTY_LAYER, amt: 'NCD' };
    const ft = Number(m[3]);
    return { amt: m[1] === 'VER VIS' ? 'VV' : m[1], type: m[2] || '', h: ft % 100 ? String(ft) : String(ft / 100).padStart(3, '0') };
  });
  return out.length ? out : [{ ...EMPTY_LAYER }];
}

/** Cuaca tanpa intensitas → intensitasnya boleh ditulis (hanya endapan). */
export const isPrecip = (code) => PRECIP_RE.test(code) && !/^(VC|DR|BL)/.test(code);
/** "FBL RA BR" → [{ inten: 'FBL', code: 'RA' }, { inten: '', code: 'BR' }] */
export function weatherGroups(v) {
  const out = [];
  let inten = '';
  normWeather(v).split(' ').filter((x) => x && x !== 'NIL').forEach((x) => {
    if (INTEN.has(x)) inten = x;
    else { out.push({ inten, code: x }); inten = ''; }
  });
  return out;
}
export const weatherText = (groups) => groups.map((g) => [g.inten, g.code].filter(Boolean).join(' ')).join(' ') || 'NIL';

/** TREND: kelompok sandi METAR → penulisan laporan; kata yang sudah berbentuk laporan dibiarkan. */
export function normTrend(v) {
  const t = squeeze(v).split(' ').filter(Boolean);
  let cloud = false;
  return t.map((x, i) => {
    if (/^(NOSIG|BECMG|TEMPO|(FM|TL|AT)\d{4})$/.test(x)) { cloud = false; return x; }
    if (x === 'CLD') { cloud = true; return x; }
    if (/^(\d{5}|VRB\d{2})(G\d{2,3})?KT$/.test(x)) {
      const w = splitWind(x);
      return `WIND ${w.wind}${w.wind === 'CALM' ? '' : ' KT'}${w.windMax ? ` MAX ${w.windMax}` : ''}`;
    }
    if (/^\d{4}$/.test(x) && !['M', 'KM', 'FT'].includes(t[i + 1]) && !['MAX', 'VIS'].includes(t[i - 1])) return `VIS ${distance(Number(x))}`;
    if (/^((FEW|SCT|BKN|OVC)\d{3}(CB|TCU)?|VV\d{3})$/.test(x)) {
      const text = `${cloud ? '' : 'CLD '}${normCloud(x)}`;
      cloud = true;
      return text;
    }
    return INTEN.has(t[i - 1]) ? x : normWeather(x);
  }).join(' ');
}

export const EMPTY_FORM = {
  jenis: 'MET REPORT', cor: false, icao: 'WATT', tanggal: '', jam: '',
  wind: '', windMax: '', windMin: '', windVar: '', vis: '', rvr: '', weather: '', layers: [EMPTY_LAYER],
  t: '', dp: '', rmk: 'NIL', trend: '',
};

/** Isian form (boleh sandi singkat) → isian baku. */
export function normalizeForm(f) {
  const w = splitWind(f.wind);
  const calm = w.wind === 'CALM';
  const vis = normVis(f.vis);
  return {
    ...f,
    jam: normTime(f.jam),
    wind: w.wind,
    windMax: calm ? '' : squeeze(w.windMax ?? f.windMax),
    windMin: calm ? '' : squeeze(f.windMin),
    windVar: calm ? '' : w.windVar ?? normWindVar(f.windVar),
    vis,
    rvr: squeeze(f.rvr),
    weather: normWeather(f.weather),
    cloud: cloudFromLayers(f.layers),
    t: squeeze(f.t),
    dp: squeeze(f.dp),
    rmk: squeeze(f.rmk),
    trend: normTrend(f.trend),
  };
}

/** Baris WIND lengkap dari isian baku. */
export function windLine(n) {
  if (!n.wind) return '';
  return [
    /\d$/.test(n.wind) ? `${n.wind} KT` : n.wind,
    n.windMax && `MAX ${n.windMax}`,
    n.windMin && `MNM ${n.windMin}`,
    n.windVar && `VRB BTN ${n.windVar}`,
  ].filter(Boolean).join(' ');
}

const visMeters = (s) => {
  const m = s.match(/^(\d+) (KM|M)\b/);
  return m ? Number(m[1]) * (m[2] === 'KM' ? 1000 : 1) : s === 'CAVOK' ? 10000 : null;
};
const tempNum = (s) => (/^[M-]?\d{1,2}$/.test(s) ? Number(s.replace('M', '-')) : null);

/**
 * Pemeriksaan isian baku.
 * @returns {{ missing: string[], errors: Object<string,string>, warnings: string[] }}
 *   errors = salah format (per kolom); warnings = perlu dinilai petugas.
 */
export function checkForm(n) {
  const errors = {};
  const warnings = [];
  const missing = [['tanggal', 'tanggal'], ['jam', 'jam'], ['wind', 'angin'], ['vis', 'jarak pandang'], ['weather', 'cuaca'], ['t', 'suhu'], ['dp', 'titik embun'], ['trend', 'TREND']]
    .filter(([k]) => !n[k]).map(([, label]) => label);

  if (n.jam && !/^([01]\d|2[0-3])\.[0-5]\d$/.test(n.jam)) errors.jam = 'Tulis HHmm, mis. 0600';

  const w = n.wind.match(/^(\d{3}|VRB)\/(ABV )?(\d{2,3})$/);
  if (n.wind && n.wind !== 'CALM') {
    if (!w) errors.wind = 'Tulis mis. 32011, 32018G32, VRB02, atau CALM';
    else if (w[1] !== 'VRB' && (Number(w[1]) > 360 || Number(w[1]) % 10 || (Number(w[1]) === 0))) errors.wind = 'Arah 010–360, kelipatan 10';
  }
  const ff = w ? Number(w[3]) : null;
  if (n.windMax) {
    if (!/^\d{1,3}$/.test(n.windMax)) errors.windMax = 'Isi angka';
    else if (ff != null && Number(n.windMax) < ff + 10) warnings.push(`MAX ${n.windMax} kurang dari 10 KT di atas kecepatan rata-rata (${ff} KT).`);
  }
  if (n.windMin) {
    if (!/^\d{1,3}$/.test(n.windMin)) errors.windMin = 'Isi angka';
    else if (ff != null && Number(n.windMin) > ff) warnings.push(`MNM ${n.windMin} lebih besar dari kecepatan rata-rata (${ff} KT).`);
  }
  if (n.windVar) {
    const v = n.windVar.match(/^(\d{3})\/ AND (\d{3})\/$/);
    if (!v || [v[1], v[2]].some((x) => Number(x) > 360 || Number(x) % 10)) errors.windVar = 'Tulis mis. 280V350, kelipatan 10';
    else {
      const span = (Number(v[2]) - Number(v[1]) + 360) % 360;
      if (span < 60 || span >= 180) warnings.push(`Variasi arah ${span}°; VRB BTN dipakai untuk 60° sampai kurang dari 180°, searah jarum jam.`);
    }
  }

  const vis = visMeters(n.vis);
  const min = n.vis.match(/ (\d+) (K?M) TO \w+$/);
  if (n.vis && (vis == null || !/^(CAVOK|\d+ K?M( \d+ K?M TO (N|NE|E|SE|S|SW|W|NW))?)$/.test(n.vis))) errors.vis = 'Tulis mis. 10, 4, 4500, 4000 1200SW, atau CAVOK';
  else if (vis != null) {
    if (vis > 10000) errors.vis = 'Paling besar 10 KM';
    else if (vis !== roundVis(vis)) errors.vis = `Dibulatkan ke bawah per ${visGrid(vis).toLocaleString('id-ID')} M: ${distance(roundVis(vis))}`;
    if (min) {
      const m = Number(min[1]) * (min[2] === 'KM' ? 1000 : 1);
      if (m !== roundVis(m)) errors.vis = `Jarak pandang terpendek dibulatkan ke bawah: ${distance(roundVis(m))}`;
      else if (m >= vis) errors.vis = 'Jarak pandang terpendek harus lebih kecil dari yang umum';
      else if (m >= 1500 && m >= vis / 2) warnings.push('Jarak pandang terpendek + arah ditulis bila di bawah 1.500 M atau kurang dari 50% jarak umum.');
    }
  }

  const groups = weatherGroups(n.weather);
  const wx = groups.map((g) => g.code);
  const badWx = wx.filter((x) => !WX_RE.test(x) || /^[+-]/.test(x));
  const badInten = groups.filter((g) => g.inten && !isPrecip(g.code) && !(g.inten === 'HVY' && /^(DS|SS|FC|BL..)$/.test(g.code)));
  if (badWx.length || /\b(FBL|MOD|HVY)( (FBL|MOD|HVY)\b|$)/.test(n.weather)) errors.weather = `Tidak dikenali: ${badWx.join(' ') || n.weather}. Tulis mis. NIL, -RA, +TSRA, BR`;
  else if (badInten.length) errors.weather = `${badInten[0].code} ditulis tanpa intensitas ${badInten[0].inten}`;
  else if (groups.length > 3) errors.weather = 'Paling banyak 3 kelompok cuaca';
  else if (new Set(wx).size < wx.length) errors.weather = 'Ada cuaca yang ditulis dua kali';
  else if (vis != null && n.weather) {
    const low = min ? Math.min(vis, Number(min[1]) * (min[2] === 'KM' ? 1000 : 1)) : vis;
    if (groups.filter((g) => isPrecip(g.code)).length > 1) warnings.push('Beberapa jenis endapan digabung dalam satu kelompok, mis. RADZ.');
    if (wx.some((x) => x === 'FG' || x === 'FZFG') && low >= 1000) warnings.push('FG dipakai bila jarak pandang di bawah 1.000 M.');
    if (wx.includes('BR') && (vis < 1000 || vis > 5000)) warnings.push('BR dipakai bila jarak pandang 1.000–5.000 M.');
    if (wx.some((x) => ['HZ', 'FU', 'DU', 'SA'].includes(x)) && vis > 5000) warnings.push('HZ/FU/DU/SA dipakai bila jarak pandang 5.000 M atau kurang.');
    if (!wx.length && vis <= 5000) warnings.push(`Jarak pandang ${n.vis} tanpa cuaca penyebab (NIL).`);
  }

  const layers = (n.layers || []).filter((l) => !layerBlank(l) && l.amt !== 'NCD');
  const half = layers.find((l) => !l.amt || layerFeet(l.h) == null || (l.amt === 'VV' && l.type));
  if (half) errors.cloud = !half.amt ? 'Pilih jumlah awan' : half.amt === 'VV' && half.type ? 'VER VIS ditulis tanpa CB/TCU' : `Isi tinggi awan ${half.amt} (ratusan kaki, mis. 017)`;
  else if (layers.some((l) => layerFeet(l.h) % 100)) errors.cloud = 'Tinggi awan kelipatan 100 FT';
  else if (layers.length) {
    const h = layers.map((l) => layerFeet(l.h));
    const plain = layers.filter((l) => !l.type);
    if (h.some((x, i) => i && x < h[i - 1])) warnings.push('Lapisan awan belum urut dari yang terendah.');
    if (plain.length > 3) errors.cloud = 'Paling banyak 3 lapisan, ditambah CB/TCU';
    if (plain[1]?.amt === 'FEW') warnings.push('Lapisan awan kedua harus lebih dari 2 okta (SCT, BKN, atau OVC).');
    if (['FEW', 'SCT'].includes(plain[2]?.amt)) warnings.push('Lapisan awan ketiga harus lebih dari 4 okta (BKN atau OVC).');
    if (plain.length === layers.length && Math.min(...h) >= 5000 && !wx.some((x) => x.includes('TS'))) warnings.push('Semua awan 5.000 FT ke atas tanpa CB; cek apakah seharusnya NSC.');
  }
  if (wx.some((x) => x.includes('TS')) && n.cloud && !/\bCB\b/.test(n.cloud)) warnings.push('Ada TS, tetapi awan CB belum ditulis.');
  if (/\bCB\b/.test(n.rmk) && n.cloud && !/\bCB\b/.test(n.cloud)) warnings.push('RMK menyebut CB, tetapi awan CB belum ditulis.');
  if (n.vis === 'CAVOK' && ((n.weather && n.weather !== 'NIL') || (n.cloud && n.cloud !== 'NSC'))) warnings.push('CAVOK dipakai tanpa cuaca bermakna dan tanpa awan di bawah 5.000 FT atau CB.');

  const t = tempNum(n.t); const dp = tempNum(n.dp);
  if (n.t && t == null) errors.t = 'Isi angka bulat';
  if (n.dp && dp == null) errors.dp = 'Isi angka bulat';
  else if (t != null && dp != null && dp > t) errors.dp = 'Lebih tinggi dari suhu';
  if (t != null && (t < 5 || t > 42)) warnings.push(`Suhu ${t}°C tidak lazim untuk NTT.`);

  if (n.trend && !/^(NOSIG$|BECMG |TEMPO )/.test(n.trend)) errors.trend = 'Diawali NOSIG, BECMG, atau TEMPO';
  return { missing, errors, warnings };
}
