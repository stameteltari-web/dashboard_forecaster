/**
 * Mesin Verifikasi TAF vs METAR/SPECI (12 Jam Pertama - 6 Parameter)
 * Mengacu pada SOP BMKG Nomor: SOP/024/DM/X/2025
 * Ketentuan NCD: Tinggi awan dianggap 5000 ft, Jml Awan & Tgi Awan otomatis dinilai Benar (B).
 */

const VERIFIKATOR_DEFAULT = 'AMF 2 / Verifikator';

function formatTanggalUtc(v) {
  if (!v) return '';
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return '';
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, '0');
    const d = String(v.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const str = String(v).trim();
  const dmy = str.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  const ymd = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymd) return `${ymd[1]}-${ymd[2]}-${ymd[3]}`;
  return str.substring(0, 10);
}

function formatJamUtc(v) {
  if (v === null || v === undefined || v === '') return '';
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return '';
    return String(v.getUTCHours()).padStart(2, '0');
  }
  const h = String(v).trim().match(/^(\d{1,2})/);
  return h ? h[1].padStart(2, '0') : '';
}

function formatDateUtcYmd(dt) {
  return dt.toISOString().slice(0, 10);
}

function formatTimeUtcHm(dt) {
  return `${String(dt.getUTCHours()).padStart(2, '0')}:${String(dt.getUTCMinutes()).padStart(2, '0')}`;
}

function isBetween(v, a, b) {
  if (v === null || a === null || b === null) return false;
  return v >= Math.min(a, b) && v <= Math.max(a, b);
}

function resolveTafDateTime(su, dd, hh, mm = 0) {
  const dt = new Date(su.getTime());
  dt.setUTCHours(hh, mm, 0, 0);
  if (dd < su.getUTCDate()) {
    dt.setUTCMonth(dt.getUTCMonth() + 1);
  }
  dt.setUTCDate(dd);
  return dt;
}

function parseWeatherElements(t, isMetar = false) {
  const r = {
    windDir: null,
    windSpd: null,
    hasGust: false,
    gustSpd: 0,
    vis: null,
    hasModHeavyPrecip: false,
    precipText: '0',
    hasTSorCB: false,
    cloudAmt: null,
    cloudHeightFt: null,
  };
  let fc = false;

  String(t || '')
    .split(/\s+/)
    .forEach((tk) => {
      if (!tk) return;
      const wm = tk.match(/^(VRB|\d{3})P?(\d{2,3})(?:GP?(\d{2,3}))?KT$/);
      if (wm) {
        r.windDir = wm[1] === 'VRB' ? 'VRB' : parseInt(wm[1], 10);
        r.windSpd = parseInt(wm[2], 10);
        if (wm[3]) {
          r.hasGust = true;
          r.gustSpd = parseInt(wm[3], 10);
        }
        return;
      }
      if (tk === 'CAVOK') {
        r.vis = 10000;
        r.cloudAmt = 'CAVOK';
        r.cloudHeightFt = 5000;
        fc = true;
        return;
      }
      if (/^\d{4}$/.test(tk) && r.vis === null) {
        r.vis = parseInt(tk, 10) === 9999 ? 10000 : parseInt(tk, 10);
        return;
      }
      if (tk === 'NSW') {
        r.hasModHeavyPrecip = false;
        r.precipText = 'NSW';
        return;
      }
      if (/^(\+|-|VC)?(MI|BC|PR|DR|BL|SH|TS|FZ)?(DZ|RA|SN|SG|PL|GR|GS|UP|FG|BR|SA|DU|HZ|FU|VA|PO|SQ|FC)+$/.test(tk)) {
        if (tk.includes('TS')) r.hasTSorCB = true;
        r.precipText = tk;
        if (!tk.startsWith('-') && !tk.startsWith('VC') && /(DZ|RA|SN|SG|PL|GR|GS|UP)/.test(tk)) {
          r.hasModHeavyPrecip = true;
        }
        return;
      }
      if (!fc) {
        if (['NSC', 'SKC', 'NCD'].includes(tk)) {
          r.cloudAmt = tk;
          r.cloudHeightFt = 5000;
          fc = true;
          return;
        }
        const cm = tk.match(/^(FEW|SCT|BKN|OVC|VV)(\d{3}|\/\/\/)(CB|TCU)?$/);
        if (cm) {
          r.cloudAmt = cm[1];
          r.cloudHeightFt = cm[2] === '///' ? 5000 : parseInt(cm[2], 10) * 100;
          if (cm[3] === 'CB') r.hasTSorCB = true;
          fc = true;
          return;
        }
      } else if (tk.endsWith('CB')) {
        r.hasTSorCB = true;
      }
    });

  if (isMetar && r.precipText === '0') r.precipText = '-';
  return r;
}

function mergeElements(base, override) {
  const r = { ...base };
  if (override.windDir !== null) {
    r.windDir = override.windDir;
    r.windSpd = override.windSpd;
    r.hasGust = override.hasGust;
    r.gustSpd = override.gustSpd;
  }
  if (override.vis !== null) r.vis = override.vis;
  if (override.precipText !== '0') {
    r.hasModHeavyPrecip = override.hasModHeavyPrecip;
    r.precipText = override.precipText;
  }
  if (override.cloudAmt !== null) {
    r.cloudAmt = override.cloudAmt;
    r.cloudHeightFt = override.cloudHeightFt;
  }
  return r;
}

function parseMetarRecord(row) {
  const t = formatTanggalUtc(row.tanggal_utc);
  const j = formatJamUtc(row.jam_utc);
  const s = row.sandi_metar ? String(row.sandi_metar).trim() : '';
  if (!t || !s) return null;

  const tm = s.match(/\b(\d{2})(\d{2})(\d{2})Z\b/);
  let dt;
  if (tm) {
    const bd = new Date(`${t}T${tm[2]}:${tm[3]}:00Z`);
    const df = parseInt(tm[1], 10) - bd.getUTCDate();
    if (df === 1 || df < -25) bd.setUTCDate(bd.getUTCDate() + 1);
    else if (df === -1 || df > 25) bd.setUTCDate(bd.getUTCDate() - 1);
    dt = bd;
  } else {
    dt = new Date(`${t}T${(j || '00').padStart(2, '0')}:00:00Z`);
  }

  if (Number.isNaN(dt.getTime())) return null;

  return {
    id: row.id,
    timestamp: dt,
    tglStr: formatDateUtcYmd(dt),
    waktuStr: formatTimeUtcHm(dt),
    sandi: s,
    elements: parseWeatherElements(s, true),
  };
}

function parseTafTimeline(rawTaf, su, eu) {
  const cl = String(rawTaf || '').replace(/=/g, '').replace(/\s+/g, ' ').trim();
  if (!cl || /\b(NIL|CNL)\b/.test(cl)) return null;

  const cr = /\b(FM\d{6}|BECMG\s+\d{4}\/\d{4}|PROB(?:30|40)\s+TEMPO\s+\d{4}\/\d{4}|PROB(?:30|40)\s+\d{4}\/\d{4}|TEMPO\s+\d{4}\/\d{4})\b/g;
  const p = [];
  let li = 0;
  let mt;

  while ((mt = cr.exec(cl)) !== null) {
    if (mt.index > li) {
      p.push({
        header: p.length === 0 ? 'BASE' : p[p.length - 1].nextHeader,
        body: cl.substring(li, mt.index).trim(),
      });
    }
    if (p.length > 0) p[p.length - 1].nextHeader = mt[0];
    else p.push({ header: 'BASE', body: '', nextHeader: mt[0] });
    li = mt.index + mt[0].length;
  }

  if (p.length === 0) p.push({ header: 'BASE', body: cl });
  else p.push({ header: p[p.length - 1].nextHeader, body: cl.substring(li).trim() });

  const gs = [
    {
      type: 'BASE',
      rawHeader: 'BASE',
      start: su,
      end: eu,
      elements: parseWeatherElements(p[0].body, false),
    },
  ];

  for (let i = 1; i < p.length; i++) {
    const h = p[i].header;
    const e = parseWeatherElements(p[i].body, false);
    if (h.startsWith('FM')) {
      gs.push({
        type: 'FM',
        rawHeader: h,
        start: resolveTafDateTime(su, parseInt(h.substring(2, 4), 10), parseInt(h.substring(4, 6), 10), 0),
        end: eu,
        elements: e,
      });
    } else {
      const pm = h.match(/(\d{2})(\d{2})\/(\d{2})(\d{2})/);
      if (pm) {
        gs.push({
          type: h.startsWith('BECMG') ? 'BECMG' : h.startsWith('PROB') ? 'PROB_TEMPO' : 'TEMPO',
          rawHeader: h,
          start: resolveTafDateTime(su, parseInt(pm[1], 10), parseInt(pm[2], 10), 0),
          end: resolveTafDateTime(su, parseInt(pm[3], 10), parseInt(pm[4], 10), 0),
          elements: e,
        });
      }
    }
  }
  return gs;
}

function checkWindDir(t, o) {
  if (t.windDir === null || o.windDir === null) return 1;
  if (t.windDir === 'VRB') return o.windDir === 'VRB' || o.hasTSorCB || o.windSpd < 10 ? 1 : 0;
  if (o.windDir === 'VRB') return t.windSpd < 10 && o.windSpd < 10 ? 1 : 0;
  let d = Math.abs(t.windDir - o.windDir);
  if (d > 180) d = 360 - d;
  return d <= 60 || (d > 60 && o.windSpd < 10) ? 1 : 0;
}

function getVisClass(v) {
  if (v === null) return 5;
  if (v < 800) return 1;
  if (v < 1500) return 2;
  if (v < 3000) return 3;
  if (v <= 5000) return 4;
  return 5;
}

function checkCloudAmount(t, o) {
  if (o.cloudAmt === 'NCD' || o.cloudHeightFt === null || o.cloudHeightFt > 5000 || ['CAVOK', 'NSC', 'SKC'].includes(o.cloudAmt)) {
    return 1;
  }
  const cT = !t.cloudAmt || ['SKC', 'FEW', 'SCT', 'NSC', 'CAVOK', 'NCD'].includes(t.cloudAmt) ? 1 : 2;
  const cO = !o.cloudAmt || ['SKC', 'FEW', 'SCT', 'NSC', 'CAVOK', 'NCD'].includes(o.cloudAmt) ? 1 : 2;
  return cT === cO ? 1 : 0;
}

function checkCloudHeight(t, o) {
  if (o.cloudAmt === 'NCD' || ['CAVOK', 'NSC', 'SKC'].includes(o.cloudAmt)) return 1;
  if (o.cloudHeightFt === null || t.cloudHeightFt === null) return null;
  const dh = Math.abs(t.cloudHeightFt - o.cloudHeightFt);
  if (t.cloudHeightFt >= 5000 && o.cloudHeightFt >= 5000) return 1;
  return t.cloudHeightFt < 1000 ? (dh <= 100 ? 1 : 0) : (dh <= 0.3 * t.cloudHeightFt ? 1 : 0);
}

function evaluateSingleState(t, o) {
  const kOk =
    t.windSpd === null || o.windSpd === null
      ? 1
      : Math.abs(t.windSpd - o.windSpd) <= 10 && t.hasGust === o.hasGust
      ? 1
      : 0;
  return {
    arah: checkWindDir(t, o),
    kec: kOk,
    vis: getVisClass(t.vis) === getVisClass(o.vis) ? 1 : 0,
    precip: t.hasModHeavyPrecip === o.hasModHeavyPrecip ? 1 : 0,
    jmlAwan: checkCloudAmount(t, o),
    tinggiAwan: checkCloudHeight(t, o),
  };
}

function evaluateWithBecmgTransition(o, n, ob) {
  const so = evaluateSingleState(o, ob);
  const sn = evaluateSingleState(n, ob);
  const bSpd =
    isBetween(ob.windSpd, o.windSpd, n.windSpd) && (ob.hasGust === o.hasGust || ob.hasGust === n.hasGust) ? 1 : 0;
  let tSc = null;
  if (so.tinggiAwan !== null || sn.tinggiAwan !== null) {
    tSc = Math.max(
      so.tinggiAwan ?? 0,
      sn.tinggiAwan ?? 0,
      isBetween(ob.cloudHeightFt, o.cloudHeightFt, n.cloudHeightFt) ? 1 : 0
    );
  }
  return {
    arah: Math.max(so.arah, sn.arah),
    kec: Math.max(so.kec, sn.kec, bSpd),
    vis: Math.max(so.vis, sn.vis, isBetween(ob.vis, o.vis, n.vis) ? 1 : 0),
    precip: Math.max(so.precip, sn.precip),
    jmlAwan: Math.max(so.jmlAwan, sn.jmlAwan),
    tinggiAwan: tSc,
  };
}

function evaluateTafWithMetars({ tafId, tafKey, tglStr, jamStr, sandiTaf, forecaster, verifikator, startUtc, isComplete, statusLabel, groups, metars }) {
  const tStates = metars.map((m) => {
    let actP = { ...groups[0].elements };
    let aL = 'BASE';
    let bT = null;
    let aT = null;

    for (let i = 1; i < groups.length; i++) {
      const g = groups[i];
      if (g.type === 'FM' && m.timestamp >= g.start) {
        actP = mergeElements(actP, g.elements);
        aL = g.rawHeader;
        bT = null;
      } else if (g.type === 'BECMG') {
        if (m.timestamp >= g.end) {
          actP = mergeElements(actP, g.elements);
          aL = g.rawHeader;
          bT = null;
        } else if (m.timestamp >= g.start && m.timestamp < g.end) {
          bT = { oldEl: { ...actP }, newEl: mergeElements(actP, g.elements) };
          aL = g.rawHeader;
        }
      } else if ((g.type === 'TEMPO' || g.type === 'PROB_TEMPO') && m.timestamp >= g.start && m.timestamp < g.end) {
        aT = { group: g, groupIdx: i };
        aL = g.rawHeader;
      }
    }

    return {
      metar: m,
      actLabel: aL,
      prevailing: actP,
      becmgTransition: bT,
      actTempo: aT,
      scores: { arah: 0, kec: 0, vis: 0, precip: 0, jmlAwan: 0, tinggiAwan: null },
    };
  });

  tStates.forEach((st) => {
    st.scores = st.becmgTransition
      ? evaluateWithBecmgTransition(st.becmgTransition.oldEl, st.becmgTransition.newEl, st.metar.elements)
      : evaluateSingleState(st.prevailing, st.metar.elements);
  });

  const tmpIdx = [...new Set(tStates.filter((s) => s.actTempo).map((s) => s.actTempo.groupIdx))];
  tmpIdx.forEach((idx) => {
    const g = groups[idx];
    const sub = tStates.filter((s) => s.actTempo && s.actTempo.groupIdx === idx);
    const cKeys = {
      arah: g.elements.windDir !== null,
      kec: g.elements.windSpd !== null,
      vis: g.elements.vis !== null,
      precip: g.elements.precipText !== '0',
      jmlAwan: g.elements.cloudAmt !== null,
      tinggiAwan: g.elements.cloudHeightFt !== null,
    };

    Object.keys(cKeys).forEach((p) => {
      if (!cKeys[p]) return;
      const aSub = p === 'tinggiAwan' ? sub.filter((s) => s.scores.tinggiAwan !== null) : sub;
      const sn = aSub.length;
      if (sn === 0) return;

      const evalList = aSub.map((st, idxRow) => {
        const matchTempo = evaluateSingleState(mergeElements(st.prevailing, g.elements), st.metar.elements)[p] === 1;
        const matchBase = st.scores[p] === 1;
        return { st, idxRow, matchTempo, matchBase };
      });

      const k = evalList.filter((item) => item.matchTempo).length;
      const rat = k / sn;
      const tgt = k === 0 ? Math.round(0.3 * sn) : rat <= 0.5 ? sn : rat <= 0.6 ? k : Math.round(0.6 * sn);

      evalList.sort((a, b) => {
        if (a.matchTempo !== b.matchTempo) return a.matchTempo ? -1 : 1;
        if (a.matchBase !== b.matchBase) return a.matchBase ? -1 : 1;
        return a.idxRow - b.idxRow;
      });

      evalList.forEach((item, rank) => {
        item.st.scores[p] = rank < tgt ? 1 : 0;
      });
    });
  });

  const detailRows = [];
  const tot = { arah: 0, kec: 0, vis: 0, precip: 0, jmlAwan: 0, tinggiAwan: 0 };
  const err = { arah: 0, kec: 0, vis: 0, precip: 0, jmlAwan: 0, tinggiAwan: 0 };
  let vTgi = 0;
  const wxStats = { hit: 0, miss: 0, fa: 0, cn: 0 };
  let gustMiss = 0;
  const criticalEvents = [];
  const fmtK = (el) => (el.windSpd !== null ? (el.hasGust ? `${el.windSpd}G${el.gustSpd}` : el.windSpd) : '-');

  const compactRawStates = [];

  tStates.forEach((st) => {
    const d = st.actTempo
      ? mergeElements(st.prevailing, st.actTempo.group.elements)
      : st.becmgTransition
      ? st.becmgTransition.newEl
      : st.prevailing;
    const o = st.metar.elements;

    tot.arah += st.scores.arah;
    tot.kec += st.scores.kec;
    tot.vis += st.scores.vis;
    tot.precip += st.scores.precip;
    tot.jmlAwan += st.scores.jmlAwan;
    if (st.scores.tinggiAwan !== null) {
      vTgi++;
      tot.tinggiAwan += st.scores.tinggiAwan;
      if (st.scores.tinggiAwan === 0) err.tinggiAwan++;
    }
    if (st.scores.arah === 0) err.arah++;
    if (st.scores.kec === 0) err.kec++;
    if (st.scores.vis === 0) err.vis++;
    if (st.scores.precip === 0) err.precip++;
    if (st.scores.jmlAwan === 0) err.jmlAwan++;

    if (d.hasModHeavyPrecip && o.hasModHeavyPrecip) wxStats.hit++;
    else if (!d.hasModHeavyPrecip && o.hasModHeavyPrecip) wxStats.miss++;
    else if (d.hasModHeavyPrecip && !o.hasModHeavyPrecip) wxStats.fa++;
    else wxStats.cn++;

    if (!d.hasGust && o.hasGust) gustMiss++;

    if (!d.hasModHeavyPrecip && o.hasModHeavyPrecip) {
      criticalEvents.push({
        tanggal: st.metar.tglStr,
        waktu: st.metar.waktuStr,
        severity: 'KRITIS',
        kategori: 'Miss Presipitasi Sedang/Lebat (Wx)',
        tafVal: d.precipText === '0' ? 'Tidak ada' : d.precipText,
        metarVal: o.precipText,
      });
    }
    if (st.scores.vis === 0 && o.vis !== null && o.vis < 1500) {
      criticalEvents.push({
        tanggal: st.metar.tglStr,
        waktu: st.metar.waktuStr,
        severity: 'KRITIS',
        kategori: 'Miss Visibilitas Rendah (< 1500 m)',
        tafVal: `${d.vis} m`,
        metarVal: `${o.vis} m`,
      });
    }
    if (
      st.scores.kec === 0 &&
      o.windSpd !== null &&
      d.windSpd !== null &&
      (Math.abs(o.windSpd - d.windSpd) > 15 || (!d.hasGust && o.hasGust))
    ) {
      criticalEvents.push({
        tanggal: st.metar.tglStr,
        waktu: st.metar.waktuStr,
        severity: 'MODERAT',
        kategori: !d.hasGust && o.hasGust ? 'Miss Kejadian Wind Gust' : 'Selisih Kecepatan Angin > 15 kt',
        tafVal: `${fmtK(d)} KT`,
        metarVal: `${fmtK(o)} KT`,
      });
    }
    if (
      st.scores.tinggiAwan === 0 &&
      o.cloudHeightFt !== null &&
      o.cloudHeightFt < 1000 &&
      ['BKN', 'OVC', 'VV'].includes(o.cloudAmt)
    ) {
      criticalEvents.push({
        tanggal: st.metar.tglStr,
        waktu: st.metar.waktuStr,
        severity: 'KRITIS',
        kategori: 'Miss Ceiling Rendah (BKN/OVC < 1000 ft)',
        tafVal: `${d.cloudAmt} ${d.cloudHeightFt} ft`,
        metarVal: `${o.cloudAmt} ${o.cloudHeightFt} ft`,
      });
    }

    detailRows.push([
      st.metar.waktuStr,
      st.actLabel,
      st.metar.sandi,
      d.windDir ?? '-',
      o.windDir ?? '-',
      st.scores.arah === 1 ? 'B' : 'S',
      fmtK(d),
      fmtK(o),
      st.scores.kec === 1 ? 'B' : 'S',
      d.vis ?? '-',
      o.vis ?? '-',
      st.scores.vis === 1 ? 'B' : 'S',
      d.hasModHeavyPrecip ? d.precipText : '-',
      o.precipText,
      st.scores.precip === 1 ? 'B' : 'S',
      d.cloudAmt || '-',
      o.cloudAmt || '-',
      st.scores.jmlAwan === 1 ? 'B' : 'S',
      d.cloudHeightFt ?? '-',
      o.cloudHeightFt ?? '-',
      st.scores.tinggiAwan === null ? '-' : st.scores.tinggiAwan === 1 ? 'B' : 'S',
    ]);

    compactRawStates.push({
      actLabel: st.actLabel,
      waktuStr: st.metar.waktuStr,
      tglStr: st.metar.tglStr,
      scores: st.scores,
    });
  });

  const c = tStates.length;
  const pct = {
    arah: Number(((tot.arah / c) * 100).toFixed(2)),
    kec: Number(((tot.kec / c) * 100).toFixed(2)),
    vis: Number(((tot.vis / c) * 100).toFixed(2)),
    precip: Number(((tot.precip / c) * 100).toFixed(2)),
    jmlAwan: Number(((tot.jmlAwan / c) * 100).toFixed(2)),
    tinggiAwan: vTgi > 0 ? Number(((tot.tinggiAwan / vTgi) * 100).toFixed(2)) : null,
  };
  const rataTotal = Number(
    (pct.tinggiAwan !== null
      ? (pct.arah + pct.kec + pct.vis + pct.precip + pct.jmlAwan + pct.tinggiAwan) / 6
      : (pct.arah + pct.kec + pct.vis + pct.precip + pct.jmlAwan) / 5
    ).toFixed(2)
  );

  return {
    tafId,
    tafKey,
    tglStr,
    jamStr,
    sandiTaf,
    forecaster: forecaster || 'Belum Di-assign',
    verifikator: verifikator || VERIFIKATOR_DEFAULT,
    startUtc: startUtc.toISOString(),
    isComplete,
    statusLabel,
    obsCount: c,
    detailRows,
    rawStates: compactRawStates,
    pct,
    rataTotal,
    errors: err,
    totalErrors: Object.values(err).reduce((a, b) => a + b, 0),
    wxStats,
    gustMiss,
    criticalEvents,
  };
}

/**
 * Menghitung evaluasi untuk sekumpulan TAF & METAR dari database
 */
function runVerificationBatch(tafRows, metarRows, verifikatorName = VERIFIKATOR_DEFAULT) {
  const parsedMetars = metarRows
    .map((r) => parseMetarRecord(r))
    .filter((m) => m !== null)
    .sort((a, b) => a.timestamp - b.timestamp);

  const nowUtc = new Date();
  const evaluated = [];
  const skipLogs = [];

  for (const row of tafRows) {
    const tglStr = formatTanggalUtc(row.tanggal_utc);
    const jamStr = formatJamUtc(row.jam_utc);
    const sandiTaf = row.sandi_taf ? String(row.sandi_taf).trim() : '';
    const forecaster = row.forecaster_name ? String(row.forecaster_name).trim() : 'Belum Di-assign';

    if (!tglStr || !jamStr || !sandiTaf) {
      skipLogs.push(`TAF #${row.id}: Data tanggal/jam/sandi tidak lengkap.`);
      continue;
    }

    const startUtc = new Date(`${tglStr}T${jamStr}:00:00Z`);
    if (Number.isNaN(startUtc.getTime())) {
      skipLogs.push(`${row.taf_key}: Format tanggal/jam tidak valid.`);
      continue;
    }

    const endUtc = new Date(startUtc.getTime() + 12 * 60 * 60 * 1000);
    const matchingMetars = parsedMetars.filter((m) => m.timestamp >= startUtc && m.timestamp <= endUtc);

    if (matchingMetars.length === 0) {
      skipLogs.push(`TAF ${jamStr}Z (${tglStr}): Belum ada data METAR pada rentang validitas +12 jam.`);
      continue;
    }

    const tafTimeline = parseTafTimeline(sandiTaf, startUtc, endUtc);
    if (!tafTimeline) {
      skipLogs.push(`TAF ${jamStr}Z (${tglStr}): Sandi TAF berstatus NIL/CNL.`);
      continue;
    }

    const isComplete = nowUtc >= endUtc;
    const elapsedHours = Math.min(12, Math.max(0, (nowUtc - startUtc) / (1000 * 60 * 60)));
    const statusLabel = isComplete ? 'SELESAI (12 JAM)' : `BERJALAN (${elapsedHours.toFixed(1)}/12 JAM)`;

    const evalRes = evaluateTafWithMetars({
      tafId: row.id,
      tafKey: row.taf_key,
      tglStr,
      jamStr,
      sandiTaf,
      forecaster,
      verifikator: verifikatorName,
      startUtc,
      isComplete,
      statusLabel,
      groups: tafTimeline,
      metars: matchingMetars,
    });

    evaluated.push(evalRes);
  }

  evaluated.sort((a, b) => new Date(a.startUtc) - new Date(b.startUtc));
  return { evaluated, skipLogs };
}

/**
 * Menghitung 5 tabel rekapitulasi lengkap dari hasil evaluasi (porting cetakSheetRekapitulasi)
 */
function buildRecapitulation(evaluatedTafs) {
  const fMap = {};
  evaluatedTafs.forEach((t) => {
    const name = t.forecaster || 'Belum Di-assign';
    if (!fMap[name]) {
      fMap[name] = {
        forecaster: name,
        tafCount: 0,
        sAkur: 0,
        sArah: 0,
        sKec: 0,
        sVis: 0,
        sWx: 0,
        sJml: 0,
        sTgi: 0,
        vTgiCount: 0,
        eCnt: { Arah: 0, Kec: 0, Vis: 0, Wx: 0, 'Jml Awan': 0, 'Tgi Awan': 0 },
        tErr: 0,
        obsCount: 0,
        wxH: 0,
        wxM: 0,
        wxFA: 0,
        wxCN: 0,
        gMiss: 0,
      };
    }
    const f = fMap[name];
    f.tafCount++;
    f.sAkur += Number(t.rataTotal || 0);
    f.sArah += Number(t.pct.arah || 0);
    f.sKec += Number(t.pct.kec || 0);
    f.sVis += Number(t.pct.vis || 0);
    f.sWx += Number(t.pct.precip || 0);
    f.sJml += Number(t.pct.jmlAwan || 0);
    if (t.pct.tinggiAwan !== null && t.pct.tinggiAwan !== undefined) {
      f.sTgi += Number(t.pct.tinggiAwan);
      f.vTgiCount++;
    }
    f.eCnt.Arah += t.errors.arah || 0;
    f.eCnt.Kec += t.errors.kec || 0;
    f.eCnt.Vis += t.errors.vis || 0;
    f.eCnt.Wx += t.errors.precip || 0;
    f.eCnt['Jml Awan'] += t.errors.jmlAwan || 0;
    f.eCnt['Tgi Awan'] += t.errors.tinggiAwan || 0;
    f.tErr += t.totalErrors || 0;
    f.obsCount += t.obsCount || 0;
    f.wxH += t.wxStats.hit || 0;
    f.wxM += t.wxStats.miss || 0;
    f.wxFA += t.wxStats.fa || 0;
    f.wxCN += t.wxStats.cn || 0;
    f.gMiss += t.gustMiss || 0;
  });

  const fNames = Object.keys(fMap).sort();

  // Tabel 1: Kinerja per Forecaster
  const forecasterSummary = fNames.map((n) => {
    const f = fMap[n];
    const cnt = f.tafCount;
    let maxParam = 'Tidak ada';
    let maxVal = 0;
    Object.keys(f.eCnt).forEach((k) => {
      if (f.eCnt[k] > maxVal) {
        maxVal = f.eCnt[k];
        maxParam = `${k} (${maxVal}x)`;
      }
    });
    return {
      forecaster: n,
      tafCount: cnt,
      akurasiTaf: Number((f.sAkur / cnt).toFixed(2)),
      totalErrors: f.tErr,
      mostErrorParam: maxParam,
      arah: Number((f.sArah / cnt).toFixed(2)),
      kec: Number((f.sKec / cnt).toFixed(2)),
      vis: Number((f.sVis / cnt).toFixed(2)),
      wx: Number((f.sWx / cnt).toFixed(2)),
      jmlAwan: Number((f.sJml / cnt).toFixed(2)),
      tinggiAwan: f.vTgiCount > 0 ? Number((f.sTgi / f.vTgiCount).toFixed(2)) : null,
    };
  });

  // Tabel 2: Skill Wx & Wind Gust
  const wxSkillSummary = fNames.map((n) => {
    const f = fMap[n];
    const pod = f.wxH + f.wxM > 0 ? (f.wxH / (f.wxH + f.wxM)) * 100 : 100;
    const far = f.wxH + f.wxFA > 0 ? (f.wxFA / (f.wxH + f.wxFA)) * 100 : 0;
    let note = 'Baik';
    if (f.wxM > 0) note = `Waspada: ${f.wxM}x hujan tidak terprakirakan`;
    else if (f.wxFA >= 3) note = 'Over-forecast hujan';

    return {
      forecaster: n,
      tafCount: f.tafCount,
      obsCount: f.obsCount,
      hit: f.wxH,
      miss: f.wxM,
      falseAlarm: f.wxFA,
      correctNegative: f.wxCN,
      pod: Number(pod.toFixed(1)),
      far: Number(far.toFixed(1)),
      gustMiss: f.gMiss,
      note,
    };
  });

  // Tabel 3: Change Group
  const cgMap = {};
  evaluatedTafs.forEach((t) => {
    (t.rawStates || []).forEach((st) => {
      let g = 'BASE';
      if (st.actLabel.startsWith('BECMG')) g = 'BECMG';
      else if (st.actLabel.startsWith('FM')) g = 'FM';
      else if (st.actLabel.startsWith('PROB')) g = 'PROB TEMPO';
      else if (st.actLabel.startsWith('TEMPO')) g = 'TEMPO';

      if (!cgMap[g]) {
        cgMap[g] = {
          obs: 0,
          vTgiObs: 0,
          b: { arah: 0, kec: 0, vis: 0, precip: 0, jmlAwan: 0, tinggiAwan: 0 },
          s: { Arah: 0, Kec: 0, Vis: 0, Wx: 0, 'Jml Awan': 0, 'Tgi Awan': 0 },
        };
      }
      const c = cgMap[g];
      c.obs++;
      c.b.arah += st.scores.arah;
      c.b.kec += st.scores.kec;
      c.b.vis += st.scores.vis;
      c.b.precip += st.scores.precip;
      c.b.jmlAwan += st.scores.jmlAwan;
      if (st.scores.tinggiAwan !== null) {
        c.vTgiObs++;
        c.b.tinggiAwan += st.scores.tinggiAwan;
        if (st.scores.tinggiAwan === 0) c.s['Tgi Awan']++;
      }
      if (st.scores.arah === 0) c.s.Arah++;
      if (st.scores.kec === 0) c.s.Kec++;
      if (st.scores.vis === 0) c.s.Vis++;
      if (st.scores.precip === 0) c.s.Wx++;
      if (st.scores.jmlAwan === 0) c.s['Jml Awan']++;
    });
  });

  const changeGroupSummary = ['BASE', 'FM', 'BECMG', 'TEMPO', 'PROB TEMPO']
    .filter((k) => cgMap[k])
    .map((g) => {
      const c = cgMap[g];
      const n = c.obs;
      const hTgi = c.vTgiObs > 0;
      const pTgi = hTgi ? (c.b.tinggiAwan / c.vTgiObs) * 100 : null;
      const arah = (c.b.arah / n) * 100;
      const kec = (c.b.kec / n) * 100;
      const vis = (c.b.vis / n) * 100;
      const wx = (c.b.precip / n) * 100;
      const jmlAwan = (c.b.jmlAwan / n) * 100;
      const avg = hTgi ? (arah + kec + vis + wx + jmlAwan + pTgi) / 6 : (arah + kec + vis + wx + jmlAwan) / 5;

      let totalSalah = 0;
      let worstParam = 'Tidak ada';
      let worstVal = 0;
      Object.keys(c.s).forEach((k) => {
        totalSalah += c.s[k];
        if (c.s[k] > worstVal) {
          worstVal = c.s[k];
          worstParam = `${k} (${worstVal}x)`;
        }
      });

      return {
        group: g,
        obsCount: n,
        avgAccuracy: Number(avg.toFixed(1)),
        arah: Number(arah.toFixed(1)),
        kec: Number(kec.toFixed(1)),
        vis: Number(vis.toFixed(1)),
        wx: Number(wx.toFixed(1)),
        jmlAwan: Number(jmlAwan.toFixed(1)),
        tinggiAwan: pTgi !== null ? Number(pTgi.toFixed(1)) : null,
        totalSalah,
        worstParam,
      };
    });

  // Tabel 4: Blindspot per 3 jam UTC
  const hMap = {};
  evaluatedTafs.forEach((t) => {
    (t.rawStates || []).forEach((st) => {
      const hh = parseInt(String(st.waktuStr || '00:00').substring(0, 2), 10);
      const startBlk = Math.floor(hh / 3) * 3;
      const endBlk = startBlk + 3;
      const rangeLabel = `${String(startBlk).padStart(2, '0')}:00 - ${String(endBlk).padStart(2, '0')}:00 UTC`;
      if (!hMap[rangeLabel]) hMap[rangeLabel] = { obs: 0, vTgi: 0, a: 0, k: 0, v: 0, w: 0, j: 0, t: 0 };
      const h = hMap[rangeLabel];
      h.obs++;
      h.a += st.scores.arah;
      h.k += st.scores.kec;
      h.v += st.scores.vis;
      h.w += st.scores.precip;
      h.j += st.scores.jmlAwan;
      if (st.scores.tinggiAwan !== null) {
        h.vTgi++;
        h.t += st.scores.tinggiAwan;
      }
    });
  });

  const blindspotSummary = Object.keys(hMap)
    .sort()
    .map((rangeLabel) => {
      const h = hMap[rangeLabel];
      const n = h.obs;
      const hTgi = h.vTgi > 0;
      const vls = {
        Arah: (h.a / n) * 100,
        Kec: (h.k / n) * 100,
        Vis: (h.v / n) * 100,
        Wx: (h.w / n) * 100,
        'Jml Awan': (h.j / n) * 100,
      };
      if (hTgi) vls['Tgi Awan'] = (h.t / h.vTgi) * 100;

      const vals = Object.values(vls);
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      let weakest = '-';
      let minVal = 101;
      Object.keys(vls).forEach((k) => {
        if (vls[k] < minVal) {
          minVal = vls[k];
          weakest = k;
        }
      });

      return {
        rangeLabel,
        obsCount: n,
        avgAccuracy: Number(avg.toFixed(1)),
        arah: Number(vls.Arah.toFixed(1)),
        kec: Number(vls.Kec.toFixed(1)),
        vis: Number(vls.Vis.toFixed(1)),
        wx: Number(vls.Wx.toFixed(1)),
        jmlAwan: Number(vls['Jml Awan'].toFixed(1)),
        tinggiAwan: hTgi ? Number(vls['Tgi Awan'].toFixed(1)) : null,
        weakestParam: minVal < 100 ? `${weakest} (${minVal.toFixed(0)}%)` : 'Semua 100%',
        status: avg < 75 ? 'TITIK BUTA (PERLU ATENSI)' : avg < 90 ? 'CUKUP' : 'OPTIMAL',
      };
    });

  // Tabel 5: Safety & Severity Log
  const criticalLogs = [];
  evaluatedTafs.forEach((t) => {
    (t.criticalEvents || []).forEach((ev) => {
      criticalLogs.push({
        tafKey: t.tafKey,
        tanggal: ev.tanggal,
        waktu: ev.waktu,
        forecaster: t.forecaster,
        severity: ev.severity,
        kategori: ev.kategori,
        tafVal: ev.tafVal,
        metarVal: ev.metarVal,
      });
    });
  });

  return {
    forecasterSummary,
    wxSkillSummary,
    changeGroupSummary,
    blindspotSummary,
    criticalLogs,
  };
}

module.exports = {
  VERIFIKATOR_DEFAULT,
  formatTanggalUtc,
  formatJamUtc,
  parseMetarRecord,
  parseTafTimeline,
  runVerificationBatch,
  buildRecapitulation,
};
