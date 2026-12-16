/**
 * Input Cepat Peringatan Bandara — fungsi murni untuk mengisi state `periods`
 * ({ pagi|siang|malam|dinihari: createEmptyPeriodState() }). Bentuk data sama
 * dengan form (BandaraPage); tidak ada perubahan format simpan.
 */
import { BANDARA_PERIODS, createEmptyPeriodState, formatVis } from './bandaraHelpers.js';
import { GEN_CODES, RAIN_CODES, sortRange } from './weeklyQuickInput.js';
import { weatherOptions, rainOptions } from './wilayahHelpers.js';

export const PERIOD_IDS = BANDARA_PERIODS.map(p => p.id);

const PERIOD_WORDS = {
  PAGI: ['pagi'],
  SIANG: ['siang'],
  MALAM: ['malam'],
  DINI: ['dinihari'],
  DINIHARI: ['dinihari'],
  SEMUA: PERIOD_IDS,
  ALL: PERIOD_IDS,
};

/** Kelompok field per bagian (untuk "samakan" dan pratinjau). */
export const SECTION_FIELDS = {
  suhu: ['suhu_min', 'suhu_max'],
  vis: ['vis_val', 'vis_max', 'vis_unit'],
  cuaca: ['genA', 'genB'],
  angin: ['angin_min', 'angin_max', 'arah_min', 'arah_max'],
  awan: ['awan'],
  hujan: ['rainOn', 'rainA', 'rainB', 'petir', 'angin'],
};

export const periodLabel = (id) => BANDARA_PERIODS.find(p => p.id === id)?.label || id;

const num = (s) => String(Number(s));
function sortNum(a, b) {
  return Number(a) <= Number(b) ? [num(a), num(b)] : [num(b), num(a)];
}

function parseCodeRange(text, codes, options) {
  const parts = text.split('-');
  if (parts.length > 2) return null;
  const vals = parts.map(p => codes[p]);
  if (vals.some(v => !v)) return null;
  return sortRange(vals[0], vals[1] || '-', options);
}

/** Satu lapisan awan dengan format CloudCodeBuilder, mis. "SCT CB 1800 FT". */
function cloudLayer(m) {
  const height = Number(m[2]) * 100;
  return [m[1], m[3] || '', `${height} FT`].filter(Boolean).join(' ');
}

/**
 * Format sandi: `PERIODE… [suhu] [vis] [cuaca] [angin] [awan…] [+hujan] [P] [A] [NIL]`
 *   mis. "SEMUA 9KM 090-150/05-15KT FEW020", "SIANG 29-32 CB-BT SCT018CB +HR-HS P"
 * @returns {{ entries: Array<{line, periods, patch}>, errors: Array<{line, text, message}> }}
 */
export function parseBandaraCode(text) {
  const entries = [];
  const errors = [];
  String(text || '').split(/\r?\n/).forEach((raw, idx) => {
    const line = idx + 1;
    const src = raw.replace(/[,;]/g, ' ').trim();
    if (!src || src.startsWith('#')) return;
    const tokens = src.toUpperCase().split(/\s+/);
    const fail = (message) => errors.push({ line, text: raw.trim(), message });

    const periods = [];
    let i = 0;
    for (; i < tokens.length; i += 1) {
      const ids = PERIOD_WORDS[tokens[i]];
      if (!ids) break;
      ids.forEach(id => { if (!periods.includes(id)) periods.push(id); });
    }
    if (!periods.length) return fail(`Periode "${tokens[0]}" tidak dikenal (PAGI, SIANG, MALAM, DINI, SEMUA)`);

    const patch = {};
    const clouds = [];
    let hasRain = false;
    let flagPA = false;
    let m;
    for (; i < tokens.length; i += 1) {
      const t = tokens[i];
      if ((m = t.match(/^(\d{1,2})-(\d{1,2})$/))) {
        if ('suhu_min' in patch) return fail(`Suhu ditulis dua kali ("${t}")`);
        [patch.suhu_min, patch.suhu_max] = sortNum(m[1], m[2]);
      } else if (/^\d{1,2}$/.test(t) && !('suhu_min' in patch)) {
        patch.suhu_min = num(t); patch.suhu_max = '';
      } else if ((m = t.match(/^(\d+(?:\.\d+)?)(?:-(\d+(?:\.\d+)?))?(KM|M)$/))) {
        if ('vis_val' in patch) return fail(`Visibilitas ditulis dua kali ("${t}")`);
        const [a, b] = m[2] ? sortNum(m[1], m[2]) : [num(m[1]), ''];
        patch.vis_val = a; patch.vis_max = b === a ? '' : b;
        patch.vis_unit = m[3] === 'KM' ? 'Km' : 'm';
      } else if ((m = t.match(/^(?:(\d{3})(?:-(\d{3}))?|VRB)\/(\d{1,3})(?:-(\d{1,3}))?KT$/))) {
        if ('angin_min' in patch) return fail(`Angin ditulis dua kali ("${t}")`);
        if (m[1]) {
          const [d1, d2] = m[2] ? sortNum(m[1], m[2]) : [m[1], ''];
          if (Number(d1) > 360 || (d2 && Number(d2) > 360)) return fail(`Arah angin "${t}" melebihi 360°`);
          patch.arah_min = num(d1); patch.arah_max = d2 && d2 !== d1 ? num(d2) : '';
        } else {
          // VRB: form hanya menerima angka, jadi arah dikosongkan.
          patch.arah_min = ''; patch.arah_max = '';
        }
        const [s1, s2] = m[4] ? sortNum(m[3], m[4]) : [num(m[3]), ''];
        patch.angin_min = s1; patch.angin_max = s2 === s1 ? '' : s2;
      } else if ((m = t.match(/^(FEW|SCT|BKN|OVC)(\d{3})(CB|TCU)?$/))) {
        clouds.push(cloudLayer(m));
      } else if (t.startsWith('+')) {
        const r = parseCodeRange(t.slice(1), RAIN_CODES, rainOptions);
        if (!r) return fail(`Kode hujan "${t}" tidak dikenal (HR, HS, HL, HSL)`);
        Object.assign(patch, { rainOn: true, rainA: r.a, rainB: r.b, petir: false, angin: false });
        hasRain = true;
      } else if (t === 'P' || t === 'A') {
        flagPA = true;
        patch[t === 'P' ? 'petir' : 'angin'] = true;
      } else if (t === 'NIL') {
        Object.assign(patch, { rainOn: false, rainA: '-', rainB: '-', petir: false, angin: false });
      } else if (!('genA' in patch) && parseCodeRange(t, GEN_CODES, weatherOptions)) {
        const g = parseCodeRange(t, GEN_CODES, weatherOptions);
        patch.genA = g.a; patch.genB = g.b;
      } else {
        return fail(`Kode "${t}" tidak dikenal`);
      }
    }
    if (flagPA && !hasRain) return fail('P (petir) / A (angin kencang) hanya bersama potensi hujan (+HR…)');
    // "P" ditulis sebelum "+HR" → petir tetap terpasang.
    if (hasRain) {
      if (tokens.includes('P')) patch.petir = true;
      if (tokens.includes('A')) patch.angin = true;
    }
    if (clouds.length) patch.awan = clouds.join(' - ');
    if (!Object.keys(patch).length) return fail('Tidak ada isian setelah nama periode');

    entries.push({ line, periods, patch });
  });
  return { entries, errors };
}

/** Terapkan entri berurutan (baris bawah menimpa bagian yang sama). */
export function applyBandaraEntries(periods, entries) {
  const next = {};
  PERIOD_IDS.forEach(id => { next[id] = { ...createEmptyPeriodState(), ...(periods?.[id] || {}) }; });
  entries.forEach(e => e.periods.forEach(id => { next[id] = { ...next[id], ...e.patch }; }));
  return next;
}

/** Gabungan patch per periode (untuk pratinjau). */
export function previewBandara(entries) {
  const out = {};
  entries.forEach(e => e.periods.forEach(id => { out[id] = { ...(out[id] || {}), ...e.patch }; }));
  return PERIOD_IDS.filter(id => out[id]).map(id => ({ id, label: periodLabel(id), patch: out[id] }));
}

/** Ringkasan teks dari isian (patch parsial atau periode utuh). */
export function describePeriod(p) {
  const parts = [];
  if (p.suhu_min) parts.push(p.suhu_max && p.suhu_max !== p.suhu_min ? `${p.suhu_min}-${p.suhu_max}°C` : `${p.suhu_min}°C`);
  if (p.vis_val) parts.push(formatVis(p));
  if (p.genA && p.genA !== '-') parts.push(p.genB && p.genB !== '-' ? `${p.genA} – ${p.genB}` : p.genA);
  if (p.angin_min) {
    const spd = p.angin_max ? `${p.angin_min}-${p.angin_max} KT` : `${p.angin_min} KT`;
    const dir = p.arah_min ? ` (${p.arah_max ? `${p.arah_min}-${p.arah_max}` : p.arah_min}°)` : ('arah_min' in p ? ' (VRB)' : '');
    parts.push(spd + dir);
  }
  if (p.awan) parts.push(p.awan);
  if ('rainOn' in p) {
    if (!p.rainOn) parts.push('Tanpa hujan');
    else {
      const extra = [p.petir && 'petir', p.angin && 'angin kencang'].filter(Boolean).join(' & ');
      const rain = p.rainB && p.rainB !== '-' ? `${p.rainA} – ${p.rainB.replace(/^Hujan /, '')}` : p.rainA;
      parts.push(extra ? `${rain} + ${extra}` : rain);
    }
  }
  return parts;
}

const FILLED_FIELDS = ['suhu_min', 'suhu_max', 'vis_val', 'vis_max', 'angin_min', 'angin_max', 'arah_min', 'arah_max', 'awan'];
export function periodIsFilled(p) {
  if (!p) return false;
  return FILLED_FIELDS.some(k => String(p[k] ?? '').trim() !== '')
    || (p.genA && p.genA !== '-') || Boolean(p.rainOn);
}

/** Salin seluruh isian periode `from` ke periode `targets`. */
export function copyPeriodTo(periods, from, targets) {
  const next = { ...periods };
  targets.filter(id => id !== from).forEach(id => { next[id] = { ...periods[from] }; });
  return next;
}

export function sectionValue(p, section) {
  return SECTION_FIELDS[section].map(k => p?.[k] ?? '').join('|');
}

/** Samakan satu bagian (angin/awan/…) dari periode `from` ke periode lain. */
export function syncSection(periods, from, section) {
  const fields = SECTION_FIELDS[section];
  const next = { ...periods };
  PERIOD_IDS.filter(id => id !== from).forEach(id => {
    const copy = {};
    fields.forEach(k => { copy[k] = periods[from]?.[k] ?? ''; });
    next[id] = { ...periods[id], ...copy };
  });
  return next;
}

/** Periode lain yang bagian `section`-nya sudah berisi dan berbeda (perlu konfirmasi). */
export function sectionConflicts(periods, from, section) {
  const src = sectionValue(periods[from], section);
  return PERIOD_IDS.filter(id => id !== from).filter(id => {
    const p = periods[id];
    const filled = SECTION_FIELDS[section].some(k => k !== 'vis_unit' && String(p?.[k] ?? '').trim() !== '');
    return filled && sectionValue(p, section) !== src;
  });
}
