/**
 * Met Report Generator — menerjemahkan sandi METAR/SPECI menjadi isian MET REPORT / SPECIAL REPORT.
 * Istilah mengikuti SOP AWOS No. 001/2022 Lampiran III (FBL/MOD/HVY, MAX, VRB BTN … AND …).
 * QFE dan nilai inci tidak ada di METAR; diisi petugas di halaman.
 */
const { AERODROME_BY_ICAO } = require('./tafValidator');
const { validateMetar, classify } = require('./metarValidator');

const pad2 = (n) => String(n).padStart(2, '0');
const PRECIP_RE = /(DZ|RA|SN|SG|PL|GR|GS|UP)/;
const ABV = { P: 'ABV ', M: 'BLW ' };

const speed = (raw) => (raw.startsWith('P') ? `ABV ${Number(raw.slice(1))}` : pad2(Number(raw)));
/** Jarak pandang dalam meter → "10 KM", "4 KM", "4500 M"; di bawah 3 km selalu M ("2000 M"). */
const distance = (m) => (m >= 9999 ? '10 KM' : m >= 3000 && m % 1000 === 0 ? `${m / 1000} KM` : `${m} M`);

function windText(k) {
  if (k.dir !== 'VRB' && Number(k.ffRaw.replace('P', '')) === 0) return 'CALM';
  const dir = k.dir === 'VRB' ? 'VRB' : String(k.dir).padStart(3, '0');
  return `${dir}/${speed(k.ffRaw)} KT${k.gRaw ? ` MAX ${speed(k.gRaw)}` : ''}`;
}

function wxText(k) {
  const code = `${k.desc}${k.phen}`;
  if (k.vc) return `VC${code}`;
  if (k.inten === '-') return `FBL ${code}`;
  if (k.inten === '+') return `HVY ${code}`;
  return PRECIP_RE.test(k.phen) ? `MOD ${code}` : code;
}

const cloudText = (k) => (k.kind === 'vv' ? `VER VIS ${k.h} FT` : [k.amt, k.type, `${k.h} FT`].filter(Boolean).join(' '));

/** TREND: kode waktu tetap, unsur cuaca ditulis seperti isi laporan. */
function trendText(tokens, unread) {
  let cloudSeen = false;
  return tokens.map((t) => {
    if (/^(NOSIG|BECMG|TEMPO|(FM|TL|AT)\d{4})$/.test(t)) { cloudSeen = false; return t; }
    const k = classify(t);
    if (k.kind === 'wind' && k.ffRaw) return `WIND ${windText(k)}`;
    if (k.kind === 'vis' && !k.missing) return `VIS ${distance(k.value)}`;
    if (k.kind === 'wx' && !k.missing) return wxText(k);
    if ((k.kind === 'cloud' && !k.partial) || (k.kind === 'vv' && k.h != null)) {
      const text = `${cloudSeen ? '' : 'CLD '}${cloudText(k)}`;
      cloudSeen = true;
      return text;
    }
    if (!['cavok', 'nsw', 'nsc'].includes(k.kind)) unread.push(t);
    return t;
  }).join(' ');
}

/**
 * @param {string} sandi
 * @param {{ refMs?: number, nowMs?: number }} opts refMs = acuan bulan untuk DDHHmm
 * @returns {{ fields: object|null, qnh: number|null, obsMs: number|null, notes: string[], errorCount: number }}
 */
function buildMetReport(sandi, opts = {}) {
  const v = validateMetar(sandi, opts);
  const P = v.parsed;
  const errorCount = v.issues.filter((x) => x.level === 'error').length;
  if (!P || !P.icao || P.obsMs == null) {
    return { fields: null, qnh: null, obsMs: null, errorCount, notes: ['Sandi belum terbaca. Contoh awal: METAR WATT 240600Z …'] };
  }

  // Mulai dari METAR/SPECI (heading GTS dilewati) sampai "=" pertama; RMK ikut dibaca.
  const start = Math.max(0, v.tokens.findIndex((t) => t.text === 'METAR' || t.text === 'SPECI'));
  const eq = v.tokens.findIndex((t, i) => i >= start && t.hasEq);
  const words = v.tokens.slice(start, eq < 0 ? undefined : eq + 1).map((t) => t.text);
  const timeAt = words.findIndex((t) => /^\d{6}Z$/.test(t));
  let body = words.slice(timeAt + 1).filter((t) => t && t !== '=' && !['COR', 'AUTO', 'NIL'].includes(t));
  const rmkAt = body.indexOf('RMK');
  const rmk = rmkAt >= 0 ? body.slice(rmkAt + 1) : [];
  if (rmkAt >= 0) body = body.slice(0, rmkAt);
  const trendAt = body.findIndex((t) => /^(NOSIG|BECMG|TEMPO)$/.test(t));
  const trend = trendAt >= 0 ? body.slice(trendAt) : [];
  if (trendAt >= 0) body = body.slice(0, trendAt);

  const out = { wind: [], vis: [], rvr: [], weather: [], cloud: [], temp: '', extra: [] };
  const unread = [];
  let qnh = null; let gust = false; let cavok = false;
  for (let i = 0; i < body.length; i += 1) {
    const t = body[i];
    if (t === 'WS') { out.extra.push(body.slice(i).join(' ')); break; }
    const k = classify(t);
    if (k.kind === 'wind' && k.ffRaw) { out.wind.push(windText(k)); gust = Boolean(k.gRaw); }
    else if (k.kind === 'windvar') out.wind.push(`VRB BTN ${t.slice(0, 3)}/ AND ${t.slice(4)}/`);
    else if (k.kind === 'cavok') { cavok = true; out.vis.push('CAVOK'); }
    else if (k.kind === 'vis' && !k.missing) out.vis.push(distance(k.value));
    else if (k.kind === 'visdir') out.vis.push(`${distance(k.value)} TO ${k.dir}`);
    else if (k.kind === 'rvr' && !k.missing) {
      const first = `${ABV[k.sign] || ''}${k.value} M`;
      out.rvr.push(`RWY ${k.rwy} ${k.value2 != null ? `BTN ${first} AND ${ABV[k.sign2] || ''}${k.value2} M` : first}`);
    }
    else if (k.kind === 'wx' && !k.missing) out.weather.push(wxText(k));
    else if ((k.kind === 'cloud' && !k.partial) || (k.kind === 'vv' && k.h != null)) out.cloud.push(cloudText(k));
    else if (k.kind === 'nsc' || k.kind === 'ncd') out.cloud.push(t);
    else if (k.kind === 'temp' && k.t != null && k.td != null) out.temp = t;
    else if (k.kind === 'qnh' && k.value) qnh = k.value;
    else if (k.kind === 're') out.extra.push(t);
    else unread.push(t);
  }

  const d = new Date(P.obsMs);
  const fields = {
    jenis: P.jenis === 'SPECI' ? 'SPECIAL REPORT' : 'MET REPORT',
    cor: P.cor,
    icao: P.icao,
    lokasi: (AERODROME_BY_ICAO[P.icao]?.name || '').toUpperCase(),
    tanggal: `${pad2(d.getUTCDate())}/${pad2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`,
    jam: `${pad2(d.getUTCHours())}.${pad2(d.getUTCMinutes())}`,
    wind: out.wind.join(' '),
    vis: out.vis.join(' '),
    rvr: out.rvr.join(' '),
    weather: out.weather.join(' ') || (P.nil ? '' : 'NIL'),
    cloud: out.cloud.join(' ') || (cavok ? 'NSC' : ''),
    temp: out.temp,
    rmk: [...out.extra, rmk.join(' ')].filter(Boolean).join(' ') || 'NIL',
    trend: trendText(trend, unread),
  };

  const notes = [];
  if (P.nil) notes.push('METAR ini NIL (tidak ada laporan); isi unsur cuaca secara manual.');
  else {
    const missing = [['wind', 'angin'], ['vis', 'jarak pandang'], ['cloud', 'awan'], ['temp', 'suhu/titik embun'], ['trend', 'TREND']].filter(([key]) => !fields[key]).map(([, label]) => label);
    if (qnh == null) missing.push('QNH');
    if (missing.length) notes.push(`Tidak ada di sandi, isi manual: ${missing.join(', ')}.`);
  }
  if (gust) notes.push('METAR hanya memuat angin maksimum (MAX). Tambahkan MNM bila nilai minimumnya tersedia.');
  if (unread.length) notes.push(`Bagian yang tidak terbaca: ${unread.join(' ')}. Periksa sandinya.`);
  return { fields, qnh, obsMs: P.obsMs, notes, errorCount };
}

module.exports = { buildMetReport };
