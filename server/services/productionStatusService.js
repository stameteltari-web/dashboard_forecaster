/**
 * Status produksi untuk kartu "Prioritas & Status Produk" di dashboard (hanya baca).
 * Setiap produk punya adapter yang mengembalikan kartu berbentuk seragam:
 *   { id, label, subtitle, target, targetLabel, stage, stageLabel, severity, steps[], alerts[], info[],
 *     primaryAction{key,label}, rowRef{type,tglId}|null, meta{} }
 * severity: danger | warn | info | ok | off. Tidak memakai jam tenggat (keputusan pemilik project, 2026-12-15); jam alarm ada di alarmService.js.
 * Aturan "Selesai" Harian/Mingguan/Bandara tetap: QC PASS + sosmed Terkirim (BUSINESS_RULES §2).
 */
const pool = require('../db');
const dispatchTracker = require('./sosmedDispatchTracker');
const { getConfig } = require('./dashboardProductsService');
const { UTC_HOURS, ONE_HOUR_MS, getHourSlotStatus } = require('../utils/flightDocSlots');
const { evaluateTafQuality } = require('./tafQuality');
const { metarRelation } = require('./metarVersions');
const { recentMetarErrors } = require('./metarCheck');
const { peekWxrev } = require('./wxrevService');

const SEVERITY_ORDER = { danger: 0, warn: 1, info: 2, ok: 3, off: 4 };
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MINGGUAN_DAYS = [2, 5]; // Selasa & Jumat (sama dengan logika dashboard sebelumnya)

// ── Waktu ────────────────────────────────────────────────────────────────────
function witaDateStr(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}
function dayOfWeek(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
function labelDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${HARI[dayOfWeek(dateStr)]}, ${d} ${BULAN[m - 1]} ${y}`;
}
function utcDateStr(date = new Date()) {
  return date.toISOString().slice(0, 10);
}
function hhmmUtc(value) {
  if (!value) return '';
  const d = new Date(value);
  return `${String(d.getUTCHours()).padStart(2, '0')}${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
}

// ── Teks ─────────────────────────────────────────────────────────────────────
function plain(value) {
  return String(value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\|\|\|/g, ' ')
    .replace(/[{}"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
function hasText(value) {
  return plain(value).length > 0;
}

/** Sama dengan getRequiredWarnings() di client/src/components/mingguan/PantauanSection.jsx. */
function mingguanRequiredWarnings(data) {
  const d = data || {};
  const warnings = [];
  if (!hasText(d.musim)) warnings.push('A. Musim');
  if (d.suhuLautMode === 'text') {
    if (!hasText(d.suhuLautText)) warnings.push('D. Suhu Muka Laut');
  } else {
    const s = d.suhuLaut || {};
    if (!s.min && !s.max && !s.anomaliMin && !s.anomaliMax) warnings.push('D. Suhu Muka Laut');
  }
  if (d.tekananMode === 'text') {
    if (!hasText(d.tekananText)) warnings.push('E. Tekanan Udara');
  } else {
    const t = d.tekanan || {};
    if (!t.indoMin && !t.indoMax && !t.asiaMin && !t.asiaMax && !t.ausMin && !t.ausMax) warnings.push('E. Tekanan Udara');
  }
  if (d.generalMode === 'text') {
    if (!hasText(d.generalText)) warnings.push('F. General Condition');
  } else {
    const g = d.general || {};
    if ((!g.cuacaA || g.cuacaA === '-') && !g.suhuMin && !g.suhuMax) warnings.push('F. General Condition');
  }
  return warnings;
}

function sosmedStatus(type, row, key = row.tgl) {
  if (row.status_sosmed === 'Sending' && !dispatchTracker.isActive(type, key)) return 'Belum Dikonfirmasi';
  return row.status_sosmed || 'Belum Terkirim';
}

/** Status langkah Sosmed di papan. ready = boleh dikirim (sudah QC PASS). */
function sosmedStep(sosmed, ready) {
  if (sosmed === 'Terkirim') return 'done';
  if (sosmed === 'ERROR') return 'error';
  if (sosmed === 'Sending' || sosmed === 'On Process') return 'running';
  if (sosmed === 'Belum Dikonfirmasi') return 'warn';
  return ready ? 'current' : 'todo';
}

/**
 * Kartu untuk produk bertanggal (Harian/Mingguan/Bandara):
 * langkah Simpan → QC → Sosmed (Bandara: QC otomatis), severity & aksi utama dari tahap.
 */
function buildDatedCard({ id, label, subtitle, type, tgl, row, selfQc, alerts = [], info = [] }) {
  const base = {
    id, label, subtitle, type, target: tgl, targetLabel: `Untuk ${labelDate(tgl)}`,
    alerts, info, rowRef: row ? { type, tglId: tgl } : null, meta: {},
  };
  if (!row) {
    return {
      ...base,
      stage: 'empty', stageLabel: 'Belum dibuat', severity: 'warn',
      steps: [
        { key: 'save', label: 'Simpan', state: 'todo' },
        { key: 'qc', label: selfQc ? 'QC (otomatis)' : 'QC', state: 'todo' },
        { key: 'sosmed', label: 'Sosmed', state: 'todo' },
      ],
      primaryAction: { key: 'create', label: 'Buat' },
    };
  }
  const qcPass = row.status_qc === 'QC PASS';
  const sosmed = sosmedStatus(type, row);
  const qcState = qcPass ? 'done' : (row.status_qc === 'REJECTED' || row.status_qc === 'REVISION') ? 'error' : 'current';
  const sosmedState = sosmedStep(sosmed, qcPass);

  const steps = [
    { key: 'save', label: 'Simpan', state: 'done' },
    { key: 'qc', label: selfQc ? 'QC (otomatis)' : 'QC', state: qcState, detail: row.status_qc || 'NEED QC' },
    { key: 'sosmed', label: 'Sosmed', state: sosmedState, detail: sosmed },
  ];
  base.meta = { forecaster: row.forecaster || '', statusQC: row.status_qc || 'NEED QC', statusSosmed: sosmed };

  if (!qcPass) {
    const revisi = row.status_qc === 'REJECTED' || row.status_qc === 'REVISION';
    return {
      ...base, steps,
      stage: 'qc', stageLabel: revisi ? `QC ${row.status_qc}` : 'Perlu QC', severity: 'warn',
      primaryAction: revisi ? { key: 'edit', label: 'Perbaiki' } : { key: 'qc', label: 'QC PASS' },
    };
  }
  if (sosmed === 'Terkirim') {
    return { ...base, steps, stage: 'done', stageLabel: 'Selesai', severity: 'ok', primaryAction: { key: 'preview', label: 'Preview' } };
  }
  if (sosmed === 'ERROR') {
    return { ...base, steps, stage: 'sosmed_error', stageLabel: 'Sosmed gagal', severity: 'danger', primaryAction: { key: 'send', label: 'Kirim Ulang' } };
  }
  if (sosmed === 'Belum Dikonfirmasi') {
    return { ...base, steps, stage: 'sosmed_unconfirmed', stageLabel: 'Belum dikonfirmasi', severity: 'warn', primaryAction: { key: 'send', label: 'Kirim Ulang' } };
  }
  if (sosmed === 'Sending' || sosmed === 'On Process') {
    return { ...base, steps, stage: 'sending', stageLabel: 'Mengirim…', severity: 'info', primaryAction: { key: 'preview', label: 'Preview' } };
  }
  return { ...base, steps, stage: 'send', stageLabel: 'Siap kirim', severity: 'warn', primaryAction: { key: 'send', label: 'Kirim Sosmed' } };
}

// ── Adapter: Harian ──────────────────────────────────────────────────────────
async function harianCard(today) {
  const { rows } = await pool.query(
    `SELECT to_char(tgl_id,'YYYY-MM-DD') tgl, forecaster, status_qc, status_sosmed, dinamika_atmosfer, himbauan, raw_checkboxes
       FROM database_harian WHERE tgl_id = $1`, [today]
  );
  const row = rows[0];
  const alerts = [];
  const info = [];
  if (row) {
    if (!hasText(row.dinamika_atmosfer)) alerts.push('Dinamika Atmosfer belum diisi');
    if (!hasText(row.himbauan)) alerts.push('Himbauan belum diisi');
    const raw = row.raw_checkboxes || {};
    const day1 = new Set(['waspada', 'siaga', 'awas', 'angin'].flatMap((lv) => (Array.isArray(raw[`h1_${lv}`]) ? raw[`h1_${lv}`] : [])));
    info.push(day1.size ? `${day1.size} kab/kota berperingatan hari ini` : 'Tidak ada peringatan hari ini');
  }
  const card = buildDatedCard({ id: 'harian', label: 'Peringatan Dini Harian', subtitle: 'DAILY', type: 'harian', tgl: today, row, selfQc: false, alerts, info });
  if (row && alerts.length && card.severity !== 'danger') card.severity = 'warn';
  return card;
}

// ── Adapter: Mingguan ────────────────────────────────────────────────────────
async function mingguanCard(today) {
  const { rows } = await pool.query(
    `SELECT to_char(tgl_id,'YYYY-MM-DD') tgl, forecaster, status_qc, status_sosmed, raw_json
       FROM database_prospek WHERE tgl_id = $1`, [today]
  );
  const row = rows[0];
  const dow = dayOfWeek(today);
  if (!row && !MINGGUAN_DAYS.includes(dow)) {
    let next = today;
    for (let i = 1; i <= 7; i += 1) {
      next = addDays(today, i);
      if (MINGGUAN_DAYS.includes(dayOfWeek(next))) break;
    }
    return {
      id: 'mingguan', label: 'Prospek Mingguan', subtitle: 'SEL / JUM', type: 'mingguan',
      target: next, targetLabel: `Berikutnya ${labelDate(next)}`,
      stage: 'off', stageLabel: 'Libur', severity: 'off', steps: [], alerts: [],
      info: ['Diproduksi setiap Selasa & Jumat'], rowRef: null, meta: {},
      primaryAction: null,
    };
  }
  const alerts = [];
  const info = [];
  if (row) {
    const missing = mingguanRequiredWarnings(row.raw_json?.pantauanData);
    if (missing.length) alerts.push(`Field wajib belum diisi: ${missing.join(', ')}`);
    info.push(`Periode ${labelDate(today).split(', ')[1]} – ${labelDate(addDays(today, 6)).split(', ')[1]}`);
  }
  const card = buildDatedCard({ id: 'mingguan', label: 'Prospek Mingguan', subtitle: 'SEL / JUM', type: 'mingguan', tgl: today, row, selfQc: false, alerts, info });
  if (row && alerts.length && card.severity !== 'danger') card.severity = 'warn';
  return card;
}

// ── Adapter: Bandara ─────────────────────────────────────────────────────────
const BANDARA_PERIODS = [['pagi', 'Pagi'], ['siang', 'Siang'], ['malam', 'Malam'], ['dinihari', 'Dini Hari']];
function bandaraPeriodEmpty(p) {
  if (!p || typeof p !== 'object') return true;
  const filled = (v) => v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim() !== '-';
  return !['genA', 'suhu_min', 'suhu_max', 'angin_min', 'angin_max', 'vis_val', 'vis_max', 'awan'].some((k) => filled(p[k]));
}
/** H+1 dari hari UTC (sama dengan form Bandara): pukul 00.00–07.59 WITA masih termasuk hari sebelumnya. */
async function bandaraCard(todayUtc) {
  const tgl = addDays(todayUtc, 1);
  const { rows } = await pool.query(
    `SELECT to_char(tgl_id,'YYYY-MM-DD') tgl, forecaster, status_qc, status_sosmed, raw_json, peringatan
       FROM database_bandara WHERE tgl_id = $1`, [tgl]
  );
  const row = rows[0];
  const alerts = [];
  const info = [];
  if (row) {
    const raw = row.raw_json || {};
    const empty = BANDARA_PERIODS.filter(([k]) => bandaraPeriodEmpty(raw[k])).map(([, l]) => l);
    if (empty.length) alerts.push(`Periode belum diisi: ${empty.join(', ')}`);
    info.push(hasText(row.peringatan) ? 'Ada peringatan dini' : 'Tanpa peringatan dini');
  }
  const card = buildDatedCard({ id: 'bandara', label: 'Peringatan Bandara', subtitle: 'BESOK (H+1)', type: 'bandara', tgl, row, selfQc: true, alerts, info });
  if (row && alerts.length && card.severity !== 'danger') card.severity = 'warn';
  return card;
}

// ── Adapter: Aerodrome ───────────────────────────────────────────────────────
function inOpsHours(ops, now = new Date()) {
  if (!ops || ops.is24H) return true;
  const toMin = (s) => { const [h, m] = String(s || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  const start = toMin(ops.startUtc);
  const end = toMin(ops.endUtc);
  const cur = now.getUTCHours() * 60 + now.getUTCMinutes();
  return start <= end ? cur >= start && cur < end : cur >= start || cur < end;
}
async function aerodromeCard() {
  const { rows } = await pool.query(
    `SELECT id, warning_type, seq_no, valid_to, phenomena_json
       FROM database_aerodrome_warnings
      WHERE status = 'ACTIVE' AND action_type = 'ISSUE' AND (valid_to IS NULL OR valid_to > NOW())
      ORDER BY valid_to ASC NULLS LAST, id DESC`
  );
  const ops = getConfig().productSettings?.aerodrome?.opsConfig || { startUtc: '22:00', endUtc: '14:00' };
  const open = inOpsHours(ops);
  const opsText = ops.is24H ? '24 jam' : `${ops.startUtc}–${ops.endUtc} UTC`;
  const phen = (j) => {
    const list = Array.isArray(j) ? j : Array.isArray(j?.items) ? j.items : [];
    return list.map((p) => (typeof p === 'string' ? p : p?.code || p?.label || '')).filter(Boolean).slice(0, 2).join(', ');
  };
  const info = rows.slice(0, 3).map((r) => {
    const parts = [`${r.warning_type === 'WS_WRNG' ? 'WS' : 'AD'} WRNG ${r.seq_no}`];
    const p = phen(r.phenomena_json);
    if (p) parts.push(p);
    if (r.valid_to) parts.push(`s/d ${hhmmUtc(r.valid_to)}`);
    return parts.join(' · ');
  });
  if (rows.length > 3) info.push(`+${rows.length - 3} warning aktif lainnya`);
  if (!rows.length) info.push('Tidak ada warning aktif');
  return {
    id: 'aerodrome', label: 'Aerodrome Warning', subtitle: 'AD & WS WRNG', type: 'aerodrome',
    target: null, targetLabel: `Jam operasional ${open ? '✓' : '✗'} (${opsText})`,
    stage: rows.length ? 'active' : 'idle',
    stageLabel: rows.length ? `${rows.length} aktif` : 'Aman',
    severity: rows.length ? 'danger' : (open ? 'ok' : 'off'),
    steps: [], alerts: open ? [] : ['Di luar jam operasional'], info,
    rowRef: null, meta: { activeCount: rows.length, opsOpen: open },
    primaryAction: { key: 'open', label: rows.length ? 'Kelola Warning' : 'Terbitkan' },
  };
}

// ── Pindah ke hari UTC berikutnya (TAF & Flight Doc) ─────────────────────────
// Bila semua slot hari ini hijau, kartu menampilkan slot besok sejak 1 jam sebelum pengisian slot 00 dibuka:
// dibuka 23.00 UTC (Flight Doc -1 jam, jendela kirim TAF 60 menit) → pindah 22.00 UTC.
const NEXT_DAY_LEAD_MS = 2 * ONE_HOUR_MS;
const GREEN_SLOTS = new Set(['pdf', 'saved', 'valid']);
function showNextDay(slots, tomorrow, nowMs) {
  return nowMs >= Date.parse(`${tomorrow}T00:00:00Z`) - NEXT_DAY_LEAD_MS && slots.every((s) => GREEN_SLOTS.has(s.state));
}

// ── Adapter: Flight Doc ──────────────────────────────────────────────────────
async function flightCard(now = new Date()) {
  const today = utcDateStr(now);
  const tomorrow = addDays(today, 1);
  const { rows } = await pool.query(
    `SELECT to_char(tgl_id,'YYYY-MM-DD') tgl, jam_utc, (pdf_file_path IS NOT NULL OR pdf_base64 IS NOT NULL) has_pdf
       FROM database_flight_doc WHERE tgl_id IN ($1, $2)`, [today, tomorrow]
  );
  const docs = new Map(rows.map((r) => [`${r.tgl}_${r.jam_utc}`, r]));
  const nowMs = now.getTime();
  const slotsOf = (date) => UTC_HOURS.map((h) => {
    const doc = docs.get(`${date}_${h}`);
    const st = getHourSlotStatus(date, h, nowMs);
    let state;
    if (doc) state = doc.has_pdf ? 'pdf' : 'saved';
    else if (st.reason === 'ok') state = 'window';
    else if (st.reason === 'expired') state = 'missed';
    else state = 'upcoming';
    return { hour: h, date, state, label: { pdf: 'PDF siap', saved: 'Tersimpan', window: 'Siapkan (±1 jam)', missed: 'Terlewat', upcoming: 'Belum waktunya' }[state] };
  });
  let slots = slotsOf(today);
  const nextDay = showNextDay(slots, tomorrow, nowMs);
  if (nextDay) slots = slotsOf(tomorrow);
  // Slot 00 UTC besok dibuka pukul 23:00 UTC hari ini.
  const tomorrowStatus = getHourSlotStatus(tomorrow, '00', nowMs);
  const tomorrowDoc = docs.get(`${tomorrow}_00`);
  const candidates = [
    ...slots.filter((s) => s.state === 'window' || s.state === 'upcoming').map((s) => ({ ...s })),
    ...(!nextDay && !tomorrowDoc && tomorrowStatus.reason !== 'expired' ? [{ hour: '00', date: tomorrow, state: tomorrowStatus.reason === 'ok' ? 'window' : 'upcoming' }] : []),
  ];
  const nextSlot = candidates.find((s) => s.state === 'window') || candidates[0] || null;
  let nextText = '';
  let windowText = '';
  if (nextSlot) {
    const st = getHourSlotStatus(nextSlot.date, nextSlot.hour, nowMs);
    const openMs = st.slotMs - ONE_HOUR_MS;
    const fmt = (ms) => new Date(ms).toISOString().slice(11, 16);
    windowText = `Slot ${nextSlot.hour} UTC${nextDay ? ` ${labelDate(tomorrow)}` : nextSlot.date !== today ? ' (besok)' : ''} · dibuka ${fmt(openMs)}–${fmt(st.slotMs + ONE_HOUR_MS)} UTC`;
    if (nextSlot.state === 'upcoming') {
      const mins = Math.max(0, Math.round((openMs - nowMs) / 60000));
      nextText = `Dibuka dalam ${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    } else {
      const mins = Math.max(0, Math.round((st.slotMs + ONE_HOUR_MS - nowMs) / 60000));
      nextText = `Jendela tutup dalam ${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    }
  }
  const missed = slots.filter((s) => s.state === 'missed');
  const inWindow = nextSlot && nextSlot.state === 'window';
  let severity = 'ok';
  let stageLabel = 'Semua slot aman';
  if (missed.length) { severity = 'danger'; stageLabel = `${missed.length} slot terlewat`; }
  else if (inWindow) { severity = 'warn'; stageLabel = 'Siapkan'; }
  else if (nextSlot) { severity = 'info'; stageLabel = 'Menunggu slot'; }
  const doneCount = slots.filter((s) => s.state === 'pdf' || s.state === 'saved').length;
  return {
    id: 'flight', label: 'Flight Document', subtitle: 'SLOT 00/03/06/21 UTC', type: 'flight',
    target: nextDay ? tomorrow : today, targetLabel: windowText || `Tanggal UTC ${nextDay ? tomorrow : today}`,
    stage: missed.length ? 'missed' : inWindow ? 'window' : 'waiting', stageLabel, severity,
    steps: [], alerts: missed.length ? [`Slot ${missed.map((s) => s.hour).join(', ')} UTC belum ada dokumen`] : [],
    info: [nextText, `${doneCount}/${UTC_HOURS.length} dokumen ${nextDay ? 'hari UTC berikutnya' : 'hari ini'}`].filter(Boolean),
    rowRef: null,
    meta: { slots, nextSlot: nextSlot ? { hour: nextSlot.hour, date: nextSlot.date, state: nextSlot.state } : null },
    primaryAction: inWindow
      ? { key: 'open', label: `Buat Dokumen ${nextSlot.hour} UTC`, params: { date: nextSlot.date, jam: nextSlot.hour } }
      : { key: 'open', label: 'Buka Flight Doc' },
  };
}

// ── Adapter: TAF Hari Ini (Data TAF + hasil TAF Validator) ─────────────────────────────
// Status per slot: isi & assign dari database_taf, ditambah hasil validasi SOP TAF 2025 atas sandi
// yang tersimpan (validator hanya baca; jendela kirim dinilai terpisah dari jam sekarang).
const TAF_SLOTS = ['00', '06', '12', '18'];
const TAF_SEND_OPEN_MIN = 60;   // jendela kirim 60–45 menit sebelum validitas (SOP 15.c.4)
const TAF_SEND_CLOSE_MIN = 45;
const TAF_PREP_MIN = 90;        // mulai "Siapkan" 90 menit sebelum validitas
const hm = (ms) => { const d = new Date(ms); return `${String(d.getUTCHours()).padStart(2, '0')}.${String(d.getUTCMinutes()).padStart(2, '0')}`; };

function validateStoredTaf(sandi, startMs) {
  try {
    const d = new Date(startMs);
    const q = evaluateTafQuality(sandi, utcDateStr(d), d.getUTCHours());
    return { error: q?.errors || 0, warning: q?.warnings || 0, firstIssue: q?.issues[0] || null };
  } catch {
    return null;
  }
}

async function tafCard(now = new Date()) {
  const nowMs = now.getTime();
  const today = utcDateStr(now);
  const tomorrow = utcDateStr(new Date(Date.parse(`${today}T00:00:00Z`) + 24 * ONE_HOUR_MS));
  const { rows } = await pool.query(
    `SELECT to_char(tanggal_utc, 'YYYY-MM-DD') AS tgl, jam_utc, sandi_taf, forecaster_id, forecaster_name
       FROM database_taf WHERE tanggal_utc IN ($1::date, $2::date)`, [today, tomorrow]
  );
  const byKey = new Map(rows.map((r) => [`${r.tgl}_${String(r.jam_utc).padStart(2, '0')}`, r]));

  const STATE_LABEL = {
    valid: 'Terisi, lolos SOP', warning: 'Terisi, ada peringatan SOP', error: 'Terisi, ada galat SOP',
    unassigned: 'Terisi, belum di-assign', missing: 'Belum ada TAF', window: 'Siapkan TAF', upcoming: 'Belum waktunya',
  };
  const slotsOf = (date) => TAF_SLOTS.map((h) => {
    const startMs = Date.parse(`${date}T${h}:00:00Z`);
    const r = byKey.get(`${date}_${h}`);
    let state; let check = null;
    if (r) {
      check = validateStoredTaf(r.sandi_taf || '', startMs);
      if (check?.error) state = 'error';
      else if (check?.warning) state = 'warning';
      else state = r.forecaster_id ? 'valid' : 'unassigned';
    } else if (startMs <= nowMs) state = 'missing';
    else if (startMs - nowMs <= TAF_PREP_MIN * 60000) state = 'window';
    else state = 'upcoming';
    const parts = [STATE_LABEL[state]];
    if (r && !r.forecaster_id && state !== 'unassigned') parts.push('belum di-assign');
    if (r?.forecaster_name) parts.push(r.forecaster_name);
    if (check?.firstIssue) parts.push(`${check.firstIssue.rule}: ${check.firstIssue.message}`);
    return {
      hour: h, state, label: parts.join(' · '),
      assigned: Boolean(r?.forecaster_id), errors: check?.error || 0, warnings: check?.warning || 0,
      sandi: r && (check?.error || check?.warning) ? r.sandi_taf : undefined,
    };
  });
  let slots = slotsOf(today);
  const nextDay = showNextDay(slots, tomorrow, nowMs);
  const shown = nextDay ? tomorrow : today; // hari UTC yang ditampilkan kartu
  if (nextDay) slots = slotsOf(tomorrow);

  // Slot berikutnya (termasuk 00Z besok yang dikirim 23.00 hari ini).
  const candidates = [...TAF_SLOTS.map((h) => ({ tanggal: today, jam: h })), { tanggal: tomorrow, jam: '00' }]
    .map((c) => ({ ...c, startMs: Date.parse(`${c.tanggal}T${c.jam}:00:00Z`) }));
  const next = candidates.find((c) => c.startMs > nowMs);
  const nextFilled = next ? byKey.has(`${next.tanggal}_${next.jam}`) : false;
  const open = next ? next.startMs - TAF_SEND_OPEN_MIN * 60000 : 0;
  const close = next ? next.startMs - TAF_SEND_CLOSE_MIN * 60000 : 0;
  const nextLabel = next ? `${next.jam}Z${next.tanggal !== shown ? ' besok' : ''}` : '';
  let sendText = '';
  let sendPhase = 'later';
  if (next) {
    const win = `${hm(open)}–${hm(close)} UTC`;
    if (nowMs < open) {
      const mins = Math.round((open - nowMs) / 60000);
      sendText = `Kirim ${nextLabel} ${win} · ${mins >= 60 ? `${Math.floor(mins / 60)} j ${mins % 60} mnt` : `${mins} mnt`} lagi`;
      if (next.startMs - nowMs <= TAF_PREP_MIN * 60000) sendPhase = 'prep';
    } else if (nowMs <= close) { sendText = `Kirim ${nextLabel} ${win} · dibuka`; sendPhase = 'open'; }
    else { sendText = `Kirim ${nextLabel} ${win} · lewat (RRA)`; sendPhase = 'late'; }
  }

  const missing = slots.filter((s) => s.state === 'missing');
  const withError = slots.filter((s) => s.errors);
  const withWarning = slots.filter((s) => !s.errors && s.warnings);
  const unassigned = slots.filter((s) => (s.state !== 'missing' && s.state !== 'window' && s.state !== 'upcoming') && !s.assigned);
  const filled = slots.filter((s) => !['missing', 'window', 'upcoming'].includes(s.state)).length;
  const passed = slots.filter((s) => s.state === 'valid' || (s.state === 'unassigned' && !s.errors && !s.warnings)).length;
  const needSend = next && !nextFilled && ['prep', 'open', 'late'].includes(sendPhase);

  const alerts = [];
  if (missing.length) alerts.push(`Slot ${missing.map((s) => `${s.hour}Z`).join(', ')} belum ada TAF`);
  if (withError.length) alerts.push(`Galat SOP di ${withError.map((s) => `${s.hour}Z`).join(', ')}`);
  if (withWarning.length) alerts.push(`Peringatan SOP di ${withWarning.map((s) => `${s.hour}Z`).join(', ')}`);
  if (unassigned.length) alerts.push(`${unassigned.map((s) => `${s.hour}Z`).join(', ')} belum di-assign`);

  let severity = 'ok';
  let stage = 'ok';
  let stageLabel = `${filled}/${TAF_SLOTS.length} slot`;
  if (missing.length) { severity = 'danger'; stage = 'missed'; stageLabel = `${missing.length} slot tanpa TAF`; }
  else if (needSend && sendPhase === 'late') { severity = 'danger'; stage = 'late'; stageLabel = `TAF ${nextLabel} terlambat`; }
  else if (needSend) { severity = 'warn'; stage = 'window'; stageLabel = sendPhase === 'open' ? `Kirim ${nextLabel}` : `Siapkan ${nextLabel}`; }
  else if (withError.length) { severity = 'warn'; stage = 'attention'; stageLabel = 'Galat SOP'; }
  else if (alerts.length) { severity = 'warn'; stage = 'attention'; }
  else if (next && !nextFilled) { severity = 'info'; stage = 'waiting'; stageLabel = `Menunggu ${nextLabel}`; }

  const toValidator = (tanggal, jam, sandi) => ({ validator: true, tanggal, jam, ...(sandi ? { sandi } : {}) });
  const firstIssueSlot = withError[0] || withWarning[0];
  let primaryAction;
  if (needSend) primaryAction = { key: 'open', label: `Validasi TAF ${next.jam}Z`, params: toValidator(next.tanggal, next.jam) };
  else if (missing.length) { const m = missing[missing.length - 1]; primaryAction = { key: 'open', label: `Validasi TAF ${m.hour}Z`, params: toValidator(shown, m.hour) }; }
  else if (firstIssueSlot) primaryAction = { key: 'open', label: `Cek TAF ${firstIssueSlot.hour}Z`, params: toValidator(shown, firstIssueSlot.hour, firstIssueSlot.sandi) };
  else if (unassigned.length) primaryAction = { key: 'open', label: 'Assign Forecaster', params: {} };
  else primaryAction = { key: 'open', label: 'Buka Data TAF', params: {} };

  return {
    id: 'database-taf', label: 'TAF Hari Ini', subtitle: 'DATA TAF & VALIDATOR', type: 'taf',
    // Diutamakan di dashboard sejak 90 menit sebelum validitas slot berikutnya sampai TAF-nya tersimpan.
    urgent: Boolean(needSend),
    target: shown, targetLabel: `Tanggal UTC ${shown}${nextDay ? ' (hari berikutnya)' : ''}`,
    stage, stageLabel, severity, steps: [], alerts,
    info: [sendText, filled ? `${passed}/${filled} TAF lolos validasi SOP` : ''].filter(Boolean),
    rowRef: null,
    meta: { slots, next: next ? { tanggal: next.tanggal, jam: next.jam, filled: nextFilled, phase: sendPhase } : null },
    primaryAction,
    menu: [
      { label: 'Buka TAF Validator', params: toValidator(next?.tanggal || today, next?.jam || '00') },
      { label: 'Buka Data TAF', params: {} },
    ],
  };
}

// ── Adapter: Data METAR ──────────────────────────────────────────────────────
async function metarCard(now = new Date()) {
  const today = utcDateStr(now);
  const [logRes, countRes, setRes, wrong] = await Promise.all([
    pool.query(`SELECT trigger_type, status, message, created_at FROM metar_sync_logs ORDER BY created_at DESC LIMIT 1`),
    pool.query(`SELECT COUNT(*)::int n FROM ${await metarRelation({ withSpeci: true })} m WHERE tanggal_utc = $1`, [today]),
    pool.query(`SELECT metar_auto_sync_enabled FROM database_webhook_settings WHERE id = 1`).catch(() => ({ rows: [] })),
    recentMetarErrors(now),
  ]);
  const last = logRes.rows[0];
  const autoSync = setRes.rows[0]?.metar_auto_sync_enabled;
  const alerts = [];
  let severity = 'ok';
  let stageLabel = 'Sync normal';
  if (!last) {
    severity = 'warn'; stageLabel = 'Belum pernah sync';
  } else if (String(last.status).toUpperCase() !== 'SUCCESS') {
    severity = 'danger'; stageLabel = 'Sync gagal';
    if (last.message) alerts.push(String(last.message).slice(0, 120));
  } else if (autoSync !== false && nowMinus(last.created_at, now) > ONE_HOUR_MS) {
    severity = 'warn'; stageLabel = 'Sync terlambat';
    alerts.push('Sync terakhir lebih dari 1 jam lalu');
  }
  if (autoSync === false) alerts.push('Auto-sync dinonaktifkan');
  const refDate = wrong.length ? utcDateStr(wrong[0].slotAt) : null;
  if (wrong.length) {
    severity = 'danger';
    stageLabel = wrong.length > 1 ? `Koreksi ${wrong.length} METAR` : `Koreksi ${wrong[0].type}`;
    alerts.unshift(...wrong.map((w) => `Ada kesalahan: ${w.errors[0].replace(/\.$/, '')}${w.errors.length > 1 ? ` (+${w.errors.length - 1} galat lain)` : ''}. Segera koreksi ${w.type} ${w.waktu}.`));
  }
  return {
    id: 'database-metar', label: 'Data METAR', subtitle: 'METAR/SPECI', type: 'metar',
    target: today, targetLabel: last ? `Sync terakhir ${hhmmUtc(last.created_at)} (${last.trigger_type})` : 'Belum ada log sync',
    stage: severity, stageLabel, severity, steps: [], alerts,
    info: [`${countRes.rows[0]?.n || 0} METAR/SPECI hari ini (UTC)`],
    rowRef: null, meta: {},
    urgent: wrong.length > 0, // tampil paling depan sampai koreksinya masuk
    primaryAction: wrong.length
      ? { key: 'open', label: `Cek ${wrong[0].type} ${wrong[0].jam}Z`, params: { validator: true, sandi: wrong[0].sandi, refDate } }
      : { key: 'open', label: 'Buka Data METAR' },
    menu: wrong.length ? [{ label: 'Buka Data METAR', params: {} }] : undefined,
  };
}
function nowMinus(value, now) {
  return now.getTime() - new Date(value).getTime();
}

// ── Adapter: Info Cuaca Lewotobi (migration 034) ────────────────────────────
async function lewotobiCard(now = new Date()) {
  const base = {
    id: 'lewotobi', label: 'Info Cuaca Lewotobi', subtitle: 'Kawasan G. Lewotobi Laki-Laki', type: 'lewotobi',
    target: witaDateStr(now), steps: [], rowRef: null, meta: {},
  };
  const exists = await pool.query("SELECT to_regclass('database_lewotobi') IS NOT NULL AS ok");
  if (!exists.rows[0]?.ok) {
    return {
      ...base, targetLabel: 'Pemutakhiran 1–3 jam', stage: 'setup', stageLabel: 'Belum siap', severity: 'off',
      alerts: ['Migration 034 belum dijalankan'], info: [], primaryAction: null,
    };
  }
  const today = witaDateStr(now);
  const { rows } = await pool.query(
    `SELECT id, mode, jam_mulai, jam_berakhir, input_json->>'level' AS level, forecaster, status_qc,
            to_jsonb(lw)->>'status_sosmed' AS status_sosmed, to_char(tgl_id, 'YYYY-MM-DD') AS tgl,
            to_char(tgl_berakhir, 'YYYY-MM-DD') AS tgl_akhir, (tgl_id = $1::date) AS is_today
       FROM database_lewotobi lw ORDER BY tgl_id DESC, jam_mulai DESC, id DESC LIMIT 6`, [today]
  );
  const todayRows = rows.filter((r) => r.is_today);
  const last = rows[0];
  const info = todayRows.slice(0, 3).map((r) => `${r.jam_mulai}–${r.jam_berakhir} · ${r.mode === 'PD' ? `PD ${r.level || ''}`.trim() : 'Normal'}`);
  if (!last) {
    return {
      ...base, targetLabel: 'Belum ada terbitan', stage: 'idle', stageLabel: 'Belum ada terbitan', severity: 'off',
      alerts: [], info: [], primaryAction: { key: 'open', label: 'Buat Info Cuaca' },
    };
  }
  // Akhir berlaku terbitan terakhir (WITA = UTC+8).
  const endMs = Date.parse(`${last.tgl_akhir}T${String(last.jam_berakhir).replace('.', ':')}:00+08:00`);
  const valid = Number.isFinite(endMs) && endMs > now.getTime();
  const pd = last.mode === 'PD';
  // Cuaca buruk yang masih berlaku: infografisnya dikirim ke sosmed (Simpan → QC otomatis → Sosmed).
  let publish = null;
  if (valid && pd) {
    const sosmed = sosmedStatus('lewotobi', last, last.id);
    const resend = sosmed === 'ERROR' || sosmed === 'Belum Dikonfirmasi';
    publish = {
      steps: [
        { key: 'save', label: 'Simpan', state: 'done' },
        { key: 'qc', label: 'QC (otomatis)', state: 'done', detail: last.status_qc },
        { key: 'sosmed', label: 'Sosmed', state: sosmedStep(sosmed, true), detail: sosmed },
      ],
      alerts: resend ? [sosmed === 'ERROR' ? 'Sosmed gagal terkirim' : 'Sosmed belum dikonfirmasi'] : [],
      rowRef: { type: 'lewotobi', tglId: last.tgl, recordId: last.id },
      meta: { forecaster: last.forecaster || '', statusQC: last.status_qc, statusSosmed: sosmed },
      primaryAction: ['Terkirim', 'Sending', 'On Process'].includes(sosmed)
        ? { key: 'open', label: 'Buka Form' }
        : { key: 'send', label: resend ? 'Kirim Ulang' : 'Kirim Sosmed' },
    };
  }
  return {
    ...base,
    targetLabel: `${todayRows.length} terbitan hari ini`,
    stage: valid ? 'active' : 'expired',
    stageLabel: valid ? `Berlaku s/d ${last.jam_berakhir} WITA` : 'Masa berlaku lewat',
    severity: valid ? (pd ? 'danger' : 'ok') : 'warn',
    steps: publish?.steps || [],
    rowRef: publish?.rowRef || null,
    alerts: valid ? (pd ? [`Cuaca buruk (PD ${last.level || ''}) berlaku`.replace(' )', ')'), ...publish.alerts] : []) : ['Siapkan pemutakhiran'],
    info: info.length ? info : ['Belum ada terbitan hari ini'],
    meta: { lastId: last.id, mode: last.mode, ...publish?.meta },
    primaryAction: publish?.primaryAction || { key: 'open', label: valid ? 'Buka Form' : 'Buat Pemutakhiran' },
  };
}

// ── Adapter: WXREV NTT (hasil terakhir di memori; dashboard tidak memanggil n8n) ─────
async function wxrevCard(now = new Date()) {
  const target = addDays(witaDateStr(now), -1); // WXREV = tinjauan 24 jam yang lalu
  const data = peekWxrev();
  const current = data && !data.old && data.date === target;
  const base = {
    id: 'get-wxrev', label: 'WXREV NTT', subtitle: 'WXREV se-NTT', type: 'wxrev', target, targetLabel: `WXREV ${labelDate(target)}`,
    steps: [], rowRef: null, meta: {}, primaryAction: { key: 'open', label: 'Buka WXREV' },
  };
  if (!current) {
    return { ...base, stage: 'idle', stageLabel: 'Belum diambil', severity: 'off', alerts: [], info: ['Buka WXREV untuk mengambil dan memeriksa stasiun yang belum mengirim'] };
  }
  const missing = data.items.filter((s) => s.status === 'missing');
  const invalid = data.items.filter((s) => s.status === 'invalid');
  const name = (s) => (s.name || s.wmo).replace(/^Stasiun (Meteorologi|Klimatologi) /, '');
  const sent = data.items.length - missing.length;
  return {
    ...base,
    stage: missing.length ? 'missing' : 'ok',
    stageLabel: `${sent} dari ${data.items.length} stasiun`,
    severity: missing.length || invalid.length ? 'warn' : 'ok',
    alerts: [
      missing.length && `Belum mengirim: ${missing.map(name).join(', ')}`,
      invalid.length && `Cek format: ${invalid.map(name).join(', ')}`,
    ].filter(Boolean),
    info: [`Diambil ${hhmmUtc(data.fetchedAt)}`],
  };
}

const ADAPTERS = {
  harian: (ctx) => harianCard(ctx.today),
  mingguan: (ctx) => mingguanCard(ctx.today),
  bandara: (ctx) => bandaraCard(utcDateStr(ctx.now)),
  aerodrome: () => aerodromeCard(),
  lewotobi: (ctx) => lewotobiCard(ctx.now),
  flight: (ctx) => flightCard(ctx.now),
  'database-taf': (ctx) => tafCard(ctx.now),
  'database-metar': (ctx) => metarCard(ctx.now),
  'get-wxrev': (ctx) => wxrevCard(ctx.now),
};

/** Jalankan adapter; yang gagal menjadi kartu peringatan supaya kartu lain tetap tampil. */
async function runAdapters(adapters, ids, ctx) {
  const settled = await Promise.allSettled(ids.map((id) => adapters[id](ctx)));
  return settled.map((r, i) => (r.status === 'fulfilled'
    ? r.value
    : {
      id: ids[i], label: ids[i], type: ids[i], severity: 'warn', stage: 'error',
      stageLabel: 'Status gagal dimuat', steps: [], alerts: [String(r.reason?.message || r.reason).slice(0, 120)],
      info: [], rowRef: null, meta: {}, primaryAction: null,
    }));
}

const summarize = (cards) => ({
  action: cards.filter((c) => c.severity === 'danger' || c.severity === 'warn').length,
  progress: cards.filter((c) => c.severity === 'info').length,
  done: cards.filter((c) => c.severity === 'ok').length,
});

/**
 * Kartu untuk produk yang tampil (visibleIds dari Admin → Produk Dashboard).
 * Produk tanpa adapter dikembalikan di `others` (dirender sebagai kartu modul biasa).
 */
async function getProductionStatus({ visibleIds } = {}) {
  const now = new Date();
  const ctx = { now, today: witaDateStr(now) };
  const ids = Array.isArray(visibleIds) && visibleIds.length ? visibleIds : Object.keys(ADAPTERS);
  const supported = ids.filter((id) => ADAPTERS[id]);
  const cards = await runAdapters(ADAPTERS, supported, ctx);
  // Galat METAR tetap diberitahukan walau kartunya tidak dicentang di Admin → Produk Dashboard.
  const hiddenMetar = ids.includes('database-metar') ? null : await metarCard(now).catch(() => null);
  if (hiddenMetar?.urgent) cards.push(hiddenMetar);
  // Kartu ber-`urgent` (tenggat dekat, mis. jendela kirim TAF) selalu di depan; sisanya urut severity.
  cards.sort((a, b) => (Number(Boolean(b.urgent)) - Number(Boolean(a.urgent)))
    || ((SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9)));
  return { generatedAt: now.toISOString(), today: ctx.today, cards, others: ids.filter((id) => !ADAPTERS[id]), summary: summarize(cards) };
}

module.exports = {
  harianCard, mingguanCard, bandaraCard, witaDateStr, utcDateStr, dayOfWeek, MINGGUAN_DAYS, // alarmService
  metarCard, aerodromeCard, runAdapters, summarize, addDays, labelDate, // observerStatusService
  getProductionStatus, mingguanRequiredWarnings, inOpsHours,
};
