/**
 * Bandara Weather Forecast — Helpers & Constants
 * Pattern follows: wilayahHelpers.js pattern but for Bandara
 */
import { sanitizeHtml } from './sanitizeHtml';

// ── Period Config ──────────────────────────────────────────────────────
export const BANDARA_PERIODS = [
  { id: 'pagi',     label: 'PAGI (06-12)',     color: 'emerald', icon: 'fa-sun' },
  { id: 'siang',    label: 'SIANG (12-18)',    color: 'amber',   icon: 'fa-cloud-sun' },
  { id: 'malam',    label: 'MALAM (18-00)',    color: 'indigo',  icon: 'fa-moon' },
  { id: 'dinihari', label: 'DINI HARI (00-06)', color: 'purple',  icon: 'fa-star' },
];

/** Create a blank data object for one time-period using "pill" patterns */
export function createEmptyPeriodState() {
  return {
    suhu_min: '',
    suhu_max: '',
    vis_val: '',
    vis_max: '', // opsional: visibilitas rentang (vis_val = min)
    vis_unit: 'Km',
    genA: '-',
    genB: '-', // pill format
    angin_min: '',
    angin_max: '',
    arah_min: '',
    arah_max: '',
    awan: '',
    rainOn: false,
    rainA: '-', // pill format
    rainB: '-',
    petir: false,
    angin: false,
  };
}

/** Create initial state for all 4 periods */
export function createEmptyBandaraState() {
  return {
    pagi: createEmptyPeriodState(),
    siang: createEmptyPeriodState(),
    malam: createEmptyPeriodState(),
    dinihari: createEmptyPeriodState(),
  };
}

// ── Payload Builders ───────────────────────────────────────────────────

/** Teks visibilitas: "9 Km" atau rentang "6-9 Km" (vis_max opsional, satu satuan). */
export function formatVis(d) {
  const clean = (v) => (v === undefined || v === null ? '' : String(v).trim());
  let a = clean(d?.vis_val);
  let b = clean(d?.vis_max);
  if (a && b && Number(a) > Number(b)) [a, b] = [b, a];
  const range = a && b && a !== b ? `${a}-${b}` : a || b;
  return range ? `${range} ${d?.vis_unit || 'Km'}` : '';
}

/** Generate human-readable hujan text for one period based on explicit choices */
export function buildHujanTeks(d) {
  if (!d.rainOn || !d.rainA || d.rainA === '-') return 'NIL';

  let kalimat = `Berpotensi Hujan ${d.rainA}`;
  if (d.rainB && d.rainB !== '-') kalimat += ` hingga ${d.rainB}`;

  const parts = [];
  if (d.petir) parts.push('Petir/Kilat');
  if (d.angin) parts.push('Angin Kencang');
  if (parts.length > 0) kalimat += ' disertai ' + parts.join(' dan ');

  return kalimat;
}

/** Build combined raw_json state object for db */
export function buildBandaraPayload({ date, forecaster, periods, points, statusQC, statusSosmed, nip }) {
  // Convert NarrativeList points into raw HTML for database matching text format
  const peringatanHtml = points.map(p => p.html).join('|||');

  const payload = {
    tglId: date,
    forecaster: forecaster,
    peringatan: peringatanHtml,
    raw_json: periods,
    statusQC: statusQC || 'NEED QC',
    statusSosmed: statusSosmed || 'Belum Terkirim',
    nip: nip || ''
  };

  return payload;
}

// ── Recall Parser ──────────────────────────────────────────────────────

/** Parse the returned DB structure into frontend form state */
export function parseBandaraRecallData(data) {
  // Gabungkan tiap periode dengan state kosong agar raw_json yang tidak lengkap
  // atau rusak (mis. {"test":true}) tidak merusak form.
  let raw = data.raw_json;
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch (_e) { raw = null; }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) raw = {};
  const periods = {};
  for (const p of BANDARA_PERIODS) {
    const src = raw[p.id];
    periods[p.id] = {
      ...createEmptyPeriodState(),
      ...(src && typeof src === 'object' && !Array.isArray(src) ? src : {}),
    };
  }

  // Rebuild narrative list points
  let points = [];
  if (data.peringatan) {
    points = data.peringatan.split('|||').filter(Boolean).map(html => ({
      id: `pt_${Math.random()}`,
      html: sanitizeHtml(html)
    }));
  }

  return {
    periods,
    points,
    forecaster: data.forecaster || '',
    nip: data.nip || '',
    statusQC: data.statusQC || 'NEED QC',
    statusSosmed: data.statusSosmed || 'Belum Terkirim'
  };
}

// ── Validation ─────────────────────────────────────────────────────────

export function validateBandaraForm({ forecaster, periods }) {
  if (!forecaster) return 'Pilih Forecaster dulu, Master.';

  for (const p of BANDARA_PERIODS) {
    const d = periods[p.id];
    if (d.suhu_max && d.suhu_min && parseFloat(d.suhu_max) < parseFloat(d.suhu_min))
      return `${p.label}: Suhu Max harus >= Min!`;
    if (d.angin_min && d.angin_max && parseFloat(d.angin_max) < parseFloat(d.angin_min))
      return `${p.label}: Angin Max harus >= Min!`;
    
    if (d.rainOn && (!d.rainA || d.rainA === '-'))
      return `${p.label}: Pilih intensitas hujan atau matikan "Potensi Hujan"`;
  }

  return null;
}
