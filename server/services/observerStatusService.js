/**
 * Dashboard Observer (hanya baca): kartu Papan Produksi, kondisi terkini WATT, rekap dinas, dan log laporan.
 * Bentuk kartu sama dengan productionStatusService.js, ditambah meta.timeline[{ time, state, label }] (slot 30 menit / per jam).
 * params { to, state } pada tombol = halaman tujuan beserta state navigasinya.
 */
const pool = require('../db');
const { getConfig } = require('./dashboardProductsService');
const { metarRelation } = require('./metarVersions');
const { evaluateMetarQuality } = require('./metarQuality');
const { listWindow } = require('./metReportStore');
const { peekDay } = require('./me45Store');
const { metarCard, aerodromeCard, runAdapters, summarize, utcDateStr, witaDateStr, addDays, labelDate } = require('./productionStatusService');
const { buildMetReport } = require('../utils/metReport');
const { dutyWindows, pickDuty } = require('../utils/dutyShift');
const { hasShiftCode2Column } = require('../utils/scheduleHelpers');

const MINUTE = 60000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const SLOT = HOUR / 2;
const ALERT_WINDOW = 6 * HOUR;       // METAR kosong yang lebih lama hanya ditandai di slot, tidak diingatkan lagi
const METAR_GRACE = 20 * MINUTE;     // sync otomatis masih mengulang sampai menit ke-19 setelah jam pengamatan
const SYNOP_GRACE = 20 * MINUTE;
const REPORT_START_UTC = '21:00';    // Met Report rutin mulai jam ini (pemilik project, 2026-12-31)
const REPORT_GRACE = 15 * MINUTE;
const REPORT_LEAD = 10 * MINUTE;

const pad2 = (n) => String(n).padStart(2, '0');
const hm = (ms) => { const d = new Date(ms); return `${pad2(d.getUTCHours())}.${pad2(d.getUTCMinutes())}`; };
const hmWita = (ms) => hm(ms + 8 * HOUR);
const dayStart = (date) => Date.parse(`${date}T00:00:00Z`);
const inputUtc = (ms) => new Date(ms).toISOString().slice(0, 16);
const slotList = (start, end, step) => Array.from({ length: Math.max(0, Math.floor((end - start) / step) + 1) }, (_, i) => start + i * step);
const sameName = (a, b) => String(a || '').trim().toUpperCase() === String(b || '').trim().toUpperCase();
/** Jam (ms, urut naik) → "09.30, 09.00 UTC", terbaru lebih dulu, maks. 4. */
const listTimes = (list) => `${list.slice(-4).reverse().map(hm).join(', ')} UTC${list.length > 4 ? `, +${list.length - 4} lainnya` : ''}`;

// ── Data dasar ───────────────────────────────────────────────────────────────
/** METAR/SPECI WATT versi terakhir pada [start, end], urut jam. */
async function loadMetar(start, end) {
  const { rows } = await pool.query(
    `SELECT id, sandi_metar, observed_at, COALESCE(slot_at, observed_at) AS slot, report_type, observer_id, TRIM(COALESCE(observer_name, '')) AS observer_name
       FROM ${await metarRelation({ all: true })} m
      WHERE station_icao = 'WATT' AND COALESCE(slot_at, observed_at) BETWEEN $1 AND $2
      ORDER BY slot, report_type`, [new Date(start), new Date(end)]
  );
  return rows.map((r) => ({
    id: r.id, sandi: r.sandi_metar.trim(), observedAt: r.observed_at, slotMs: +new Date(r.slot), type: r.report_type,
    observerId: r.observer_id, observer: r.observer_name || null,
  }));
}

/**
 * Slot Met Report rutin untuk hari operasi yang memuat jam ini: 21.00 UTC sampai jam tutup operasional bandara.
 * Jam tutup tetap dipakai walau pengaturan Aerodrome dicentang 24 jam, karena rutinnya mulai lagi 21.00 UTC.
 */
function reportWindow(nowMs, ops = getConfig().productSettings?.aerodrome?.opsConfig) {
  let start = Date.parse(`${utcDateStr(new Date(nowMs))}T${REPORT_START_UTC}:00Z`);
  if (start - REPORT_LEAD > nowMs) start -= DAY;
  let end = Date.parse(`${utcDateStr(new Date(start))}T${ops?.endUtc || '14:00'}:00Z`);
  if (end <= start) end += DAY;
  return { start, end, open: nowMs <= end + REPORT_GRACE };
}

/** Slot Met Report yang wajib ada pada satu jam pengamatan? (dipakai log untuk tanggal mana pun) */
function reportExpected(slotMs, ops) {
  const w = reportWindow(slotMs, ops);
  return slotMs >= w.start && slotMs <= w.end;
}

// ── Kartu ────────────────────────────────────────────────────────────────────
async function metarToday({ now }) {
  const nowMs = +now;
  const start = dayStart(utcDateStr(now));
  const [base, rows, gts] = await Promise.all([
    metarCard(now),
    loadMetar(start - ALERT_WINDOW, start + DAY - 1),
    pool.query("SELECT created_at, details->>'status' AS status, details->>'jenis' AS jenis FROM audit_logs WHERE action = 'metar.gts_send' AND created_at > NOW() - INTERVAL '24 hours' ORDER BY created_at DESC LIMIT 1"),
  ]);
  const metar = new Map(rows.filter((r) => r.type === 'METAR').map((r) => [r.slotMs, r]));
  const timeline = slotList(start, start + DAY - SLOT, SLOT).map((ms) => {
    const row = metar.get(ms);
    const issue = row && evaluateMetarQuality(row.sandi, row.observedAt)?.issues.find((i) => i.level === 'error');
    if (row) return { ms, time: hm(ms), state: issue ? 'error' : 'ok', label: issue ? `galat: ${issue.message}` : 'masuk' };
    if (ms + METAR_GRACE <= nowMs) return { ms, time: hm(ms), state: 'missing', label: 'belum ada' };
    return { ms, time: hm(ms), state: ms <= nowMs ? 'waiting' : 'upcoming', label: ms <= nowMs ? 'menunggu GTS' : 'belum waktunya' };
  });
  const due = timeline.filter((s) => s.ms + METAR_GRACE <= nowMs);
  // Peringatan melihat 6 jam terakhir, termasuk sebelum 00 UTC.
  const from = Math.ceil((nowMs - ALERT_WINDOW) / SLOT) * SLOT;
  const missing = slotList(from, nowMs - METAR_GRACE, SLOT).filter((ms) => !metar.has(ms));
  const speci = rows.filter((r) => r.type === 'SPECI' && r.slotMs >= start).length;
  const last = gts.rows[0];

  const alerts = [...base.alerts];
  let { severity, stageLabel } = base;
  if (missing.length) {
    alerts.push(`METAR belum ada: ${listTimes(missing)}`);
    if (severity === 'ok') { severity = 'warn'; stageLabel = `${missing.length} METAR belum ada`; }
  }
  if (last?.status === 'error') {
    alerts.push(`Kirim GTS ${last.jenis || 'METAR'} terakhir gagal (${hm(+new Date(last.created_at))} UTC)`);
    if (severity === 'ok') { severity = 'warn'; stageLabel = 'Kirim GTS gagal'; }
  }
  if (severity === 'ok') stageLabel = `${due.filter((s) => s.state !== 'missing').length} dari ${due.length} masuk`;

  const next = Math.round(nowMs / SLOT) * SLOT;
  const target = metar.has(next) ? next + SLOT : next;
  return {
    ...base, label: 'METAR/SPECI', severity, stage: severity, stageLabel, alerts,
    targetLabel: `${labelDate(utcDateStr(now))} (UTC)`,
    info: [
      base.targetLabel,
      speci && `${speci} SPECI hari ini`,
      last && last.status !== 'error' && `Kirim GTS terakhir ${hm(+new Date(last.created_at))} UTC: ${last.status === 'success' ? 'success' : 'belum pasti'}`,
    ].filter(Boolean),
    meta: { timeline: timeline.map(({ time, state, label }) => ({ time, state, label })), unit: 'UTC' },
    primaryAction: base.urgent ? base.primaryAction : { key: 'open', label: `Buat METAR ${hm(target)}Z`, params: { to: '/metar-validator' } },
    menu: [
      base.urgent && { label: 'Buka METAR Validator', params: { to: '/metar-validator' } },
      { label: 'Buka Data METAR', params: { to: '/database/metar' } },
      { label: 'Buka BMKGSatu', params: { to: '/bmkgsatu' } },
    ].filter(Boolean),
  };
}

async function metReportToday({ now }) {
  const nowMs = +now;
  const win = reportWindow(nowMs);
  const base = {
    id: 'database-met-report', label: 'Met Report', subtitle: 'MET/SPECIAL REPORT', type: 'met-report',
    target: utcDateStr(new Date(win.start)), targetLabel: `${labelDate(witaDateStr(new Date(win.start)))} · ${hmWita(win.start)}–${hmWita(win.end)} WITA`,
    steps: [], rowRef: null,
    menu: [
      { label: 'Met Report Teks', params: { to: '/met-report-teks' } },
      { label: 'Met Report Generator', params: { to: '/met-report' } },
      { label: 'Data Met Report', params: { to: '/database/met-report' } },
    ],
  };
  const reports = await listWindow({ start: win.start, end: win.end + SLOT });
  if (!reports) {
    return { ...base, stage: 'setup', stageLabel: 'Belum siap', severity: 'off', alerts: ['Migration 041 belum dijalankan'], info: [], meta: {}, primaryAction: { key: 'open', label: 'Met Report Teks', params: { to: '/met-report-teks' } } };
  }
  const routine = new Map(reports.filter((r) => r.fields.jenis === 'MET REPORT').map((r) => [Date.parse(r.observedAt), r]));
  const slots = slotList(win.start, win.end, SLOT).map((ms) => {
    const r = routine.get(ms);
    if (r) return r.waStatus === 'success' ? { ms, state: 'ok', label: 'tersimpan, terkirim ke WA' } : { ms, state: 'unsent', label: r.waStatus === 'error' ? 'tersimpan, gagal kirim WA' : 'tersimpan, belum pasti terkirim ke WA' };
    if (ms + REPORT_GRACE <= nowMs) return { ms, state: 'missing', label: 'belum dibuat' };
    return ms - REPORT_LEAD <= nowMs ? { ms, state: 'waiting', label: 'waktunya dibuat' } : { ms, state: 'upcoming', label: 'belum waktunya' };
  });
  const missing = slots.filter((s) => s.state === 'missing');
  const unsent = slots.filter((s) => s.state === 'unsent');
  const current = slots.find((s) => s.state === 'waiting');
  const passed = slots.filter((s) => !['waiting', 'upcoming'].includes(s.state)).length;
  const special = reports.filter((r) => r.fields.jenis === 'SPECIAL REPORT').length;
  const saved = slots.filter((s) => ['ok', 'unsent'].includes(s.state)).length;
  const make = current || missing[missing.length - 1];

  let severity = 'ok';
  let stageLabel = `${saved} dari ${passed} dibuat`;
  if (!win.open) { severity = 'off'; stageLabel = `Selesai · ${saved} dari ${slots.length}`; }
  else if (missing.length) { severity = 'warn'; stageLabel = `${missing.length} belum dibuat`; }
  else if (unsent.length) { severity = 'warn'; stageLabel = `${unsent.length} belum terkirim`; }
  else if (current) { severity = 'info'; stageLabel = `Waktunya ${hm(current.ms)}`; }
  const summary = [`${saved} tersimpan${special ? `, ${special} SPECIAL REPORT` : ''}`];
  if (!win.open) summary.push(`mulai lagi ${REPORT_START_UTC.replace(':', '.')} UTC`);
  return {
    ...base, stage: severity, stageLabel, severity,
    alerts: win.open ? [
      missing.length && `Belum dibuat: ${listTimes(missing.map((s) => s.ms))}`,
      unsent.length && `${unsent.length} laporan belum pasti terkirim ke WA`,
    ].filter(Boolean) : [],
    info: summary,
    meta: { timeline: slots.map((s) => ({ time: hm(s.ms), state: s.state, label: s.label })), unit: 'UTC' },
    primaryAction: win.open && make
      ? { key: 'open', label: `Buat Met Report ${hm(make.ms)}`, params: { to: '/met-report-teks', state: { metTarget: { at: new Date(make.ms).toISOString() } } } }
      : { key: 'open', label: 'Met Report Teks', params: { to: '/met-report-teks' } },
  };
}

/** METAR sejak kemarin (UTC) yang belum punya observer; dibuatkan dokumen di akhir dinas, jadi hanya info. */
async function metarDocToday({ now, user }) {
  const from = addDays(utcDateStr(now), -1);
  const [rows, duty] = await Promise.all([loadMetar(dayStart(from), +now), currentDuty(user.id, +now)]);
  const open = rows.filter((r) => !r.observer).length;
  return {
    id: 'metar-doc', label: 'Metar Document', subtitle: 'ARSIP PER OBSERVER', type: 'metar-doc', target: from, targetLabel: 'METAR/SPECI sejak kemarin (UTC)',
    stage: open ? 'open' : 'ok', severity: open ? 'info' : 'ok', stageLabel: open ? `${open} belum ada observer` : 'Semua sudah di-assign',
    steps: [], alerts: [], info: [open ? 'Terisi sendiri saat Metar Document diunduh' : `${rows.length} METAR/SPECI`], rowRef: null, meta: {},
    primaryAction: { key: 'open', label: 'Buat Metar Doc', params: docParams(duty, +now) },
    menu: [{ label: 'Buka Data METAR', params: { to: '/database/metar' } }],
  };
}

function me45Today({ now }) {
  const nowMs = +now;
  const date = utcDateStr(now);
  const start = dayStart(date);
  const base = {
    id: 'me45-get', label: 'ME.45 / Synop', subtitle: 'FORMULIR HARIAN', type: 'me45', target: date, targetLabel: `${labelDate(date)} (UTC)`,
    steps: [], rowRef: null, primaryAction: { key: 'open', label: 'Buka GenME45', params: { to: '/me45-get' } },
    menu: [{ label: 'Buka BMKGSatu', params: { to: '/bmkgsatu' } }],
  };
  const day = peekDay(date);
  if (!day) return { ...base, stage: 'idle', stageLabel: 'Belum diambil', severity: 'off', alerts: [], info: ['Belum diambil hari ini. Buka GenME45 untuk mengambil data synop'], meta: {} };
  const has = new Set(day.hours);
  const slots = slotList(0, 23, 1).map((h) => {
    const ms = start + h * HOUR;
    if (has.has(h)) return { h, state: 'ok', label: 'terisi' };
    if (ms + SYNOP_GRACE <= day.at) return { h, state: 'missing', label: 'kosong saat terakhir diambil' };
    return ms <= nowMs ? { h, state: 'waiting', label: 'belum diambil' } : { h, state: 'upcoming', label: 'belum waktunya' };
  });
  const missing = slots.filter((s) => s.state === 'missing').map((s) => start + s.h * HOUR);
  const stale = slots.some((s) => s.state === 'waiting');
  return {
    ...base,
    stage: missing.length ? 'missing' : 'ok',
    severity: missing.length ? 'warn' : stale ? 'info' : 'ok',
    stageLabel: missing.length ? `${missing.length} jam kosong` : `${has.size} jam terisi`,
    alerts: missing.length ? [`Kosong: ${listTimes(missing)}`] : [],
    info: [`Terakhir diambil ${hm(day.at)} UTC`],
    meta: { timeline: slots.map((s) => ({ time: `${pad2(s.h)}.00`, state: s.state, label: s.label })), unit: 'UTC' },
  };
}

const ADAPTERS = {
  'database-metar': metarToday,
  'database-met-report': metReportToday,
  'metar-doc': metarDocToday,
  'me45-get': me45Today,
};

/** Kartu Papan Produksi untuk mode Observer. Urutannya tetap; hanya galat METAR yang naik ke atas (sudah baris pertama). */
async function getObserverStatus(user, now = new Date()) {
  const cards = await runAdapters(ADAPTERS, Object.keys(ADAPTERS), { now, user });
  return { generatedAt: now.toISOString(), today: witaDateStr(now), cards, others: [], summary: summarize(cards) };
}

// ── Rekap dinas ──────────────────────────────────────────────────────────────
async function currentDuty(userId, nowMs) {
  const today = witaDateStr(new Date(nowMs));
  const code2 = (await hasShiftCode2Column(pool)) ? 'se.shift_code_2' : 'NULL::varchar AS shift_code_2';
  const [entries, codes] = await Promise.all([
    pool.query(
      `SELECT TO_CHAR(se.duty_date, 'YYYY-MM-DD') AS duty_date, se.shift_code, ${code2}
         FROM schedule_entries se JOIN monthly_schedules ms ON ms.id = se.schedule_id
        WHERE se.user_id = $1 AND ms.status IN ('PUBLISHED', 'ARCHIVED') AND se.duty_date BETWEEN $2 AND $3`,
      [userId, addDays(today, -1), today]
    ),
    pool.query('SELECT code, name, start_time, end_time FROM shift_codes'),
  ]);
  const map = new Map(codes.rows.map((c) => [c.code, c]));
  return pickDuty(entries.rows.flatMap((e) => dutyWindows(e, map)), nowMs);
}

/** Tujuan tombol Buat Metar Doc: rentang jam dinas, sampai METAR terakhir yang sudah lewat. */
function docParams(duty, nowMs) {
  if (!duty || duty.start > nowMs) return { to: '/metar-doc' };
  const end = Math.min(duty.end, Math.floor(nowMs / SLOT) * SLOT);
  return { to: '/metar-doc', state: { metarDoc: { start: inputUtc(duty.start), end: inputUtc(Math.max(duty.start, end)) } } };
}

async function shiftRecap(user, nowMs) {
  const duty = await currentDuty(user.id, nowMs);
  if (!duty) return null;
  const until = Math.min(duty.end, nowMs);
  const started = duty.start <= nowMs;
  const [metar, reports] = started ? await Promise.all([loadMetar(duty.start, until), listWindow({ start: duty.start, end: until })]) : [[], []];
  const name = user.display_name || user.username;
  const isMine = (r) => r.observerId === user.id || (r.observer && sameName(r.observer, name));
  return {
    label: duty.label, state: duty.state, start: new Date(duty.start).toISOString(), end: new Date(duty.end).toISOString(),
    metar: {
      total: metar.length, speci: metar.filter((r) => r.type === 'SPECI').length,
      mine: metar.filter(isMine).length, unassigned: metar.filter((r) => !r.observer).length,
      errors: metar.filter((r) => evaluateMetarQuality(r.sandi, r.observedAt)?.errors).length,
    },
    metReport: reports && { mine: reports.filter((r) => r.observer?.id === user.id || r.createdById === user.id).length, total: reports.length },
    doc: started ? docParams(duty, nowMs) : null,
  };
}

// ── Kondisi terkini ──────────────────────────────────────────────────────────
async function currentConditions(now) {
  const nowMs = +now;
  const today = utcDateStr(now);
  const [metar, taf, aerodrome] = await Promise.all([
    loadMetar(nowMs - DAY, nowMs + SLOT),
    pool.query(
      `SELECT to_char(tanggal_utc, 'YYYY-MM-DD') AS tgl, jam_utc, sandi_taf, forecaster_name FROM database_taf
        WHERE tanggal_utc BETWEEN $1 AND $2 ORDER BY tanggal_utc DESC, jam_utc DESC`, [addDays(today, -1), today]
    ),
    aerodromeCard(),
  ]);
  const last = metar[metar.length - 1];
  let laporan = null;
  if (last) {
    const refMs = +new Date(last.observedAt || last.slotMs);
    const { fields, qnh } = buildMetReport(last.sandi, { nowMs: refMs, refMs });
    laporan = {
      type: last.type, sandi: last.sandi, at: new Date(last.slotMs).toISOString(),
      fields: fields && { wind: fields.wind, vis: fields.vis, weather: fields.weather, cloud: fields.cloud, temp: fields.temp, trend: fields.trend, qnh },
      errors: evaluateMetarQuality(last.sandi, last.observedAt)?.errors || 0,
    };
  }
  const tafRow = taf.rows.map((r) => ({ ...r, startMs: Date.parse(`${r.tgl}T${pad2(parseInt(r.jam_utc, 10))}:00:00Z`) }))
    .find((r) => r.startMs <= nowMs && nowMs < r.startMs + DAY);
  return {
    metar: laporan,
    taf: tafRow ? { slot: `${pad2(parseInt(tafRow.jam_utc, 10))}Z`, tanggal: tafRow.tgl, sandi: String(tafRow.sandi_taf || '').trim(), forecaster: tafRow.forecaster_name || null } : null,
    warnings: aerodrome.meta.activeCount ? aerodrome.info : [],
  };
}

async function getObserverSummary(user, now = new Date()) {
  const [kondisi, rekap] = await Promise.all([currentConditions(now), shiftRecap(user, +now)]);
  return { generatedAt: now.toISOString(), kondisi, rekap };
}

// ── Log laporan ──────────────────────────────────────────────────────────────
/** Semua laporan satu tanggal UTC: METAR/SPECI beserta Met Report pada jam yang sama, terbaru di atas. */
async function getObserverLog(user, date, now = new Date()) {
  const nowMs = +now;
  const start = dayStart(date);
  const [metar, reports] = await Promise.all([loadMetar(start, start + DAY - 1), listWindow({ start, end: start + DAY - 1 })]);
  const name = user.display_name || user.username;
  const ops = getConfig().productSettings?.aerodrome?.opsConfig;
  const rows = new Map();
  const at = (type, ms) => {
    const key = `${type}_${ms}`;
    if (!rows.has(key)) rows.set(key, { key, type, ms, at: new Date(ms).toISOString(), jam: hm(ms), metar: null, metReport: null });
    return rows.get(key);
  };
  slotList(start, Math.min(start + DAY - SLOT, nowMs - METAR_GRACE), SLOT).forEach((ms) => at('METAR', ms));
  metar.forEach((r) => {
    const q = evaluateMetarQuality(r.sandi, r.observedAt);
    at(r.type, r.slotMs).metar = {
      sandi: r.sandi, observer: r.observer, mine: r.observerId === user.id || Boolean(r.observer && sameName(r.observer, name)),
      quality: q && { score: q.score, errors: q.errors, warnings: q.warnings, issue: q.issues.find((i) => i.level !== 'info')?.message || null },
    };
  });
  (reports || []).forEach((r) => {
    at(r.fields.jenis === 'SPECIAL REPORT' ? 'SPECI' : 'METAR', Date.parse(r.observedAt)).metReport = { ...r, mine: r.observer?.id === user.id || r.createdById === user.id };
  });
  const items = [...rows.values()].sort((a, b) => b.ms - a.ms || a.type.localeCompare(b.type)).map(({ ms, ...row }) => {
    const metReportDue = Boolean(reports) && row.type === 'METAR' && ms % SLOT === 0 && ms + REPORT_GRACE <= nowMs && reportExpected(ms, ops);
    return {
      ...row, metReportDue,
      needsAction: (row.type === 'METAR' && ms % SLOT === 0 && !row.metar) || Boolean(row.metar?.quality?.errors)
        || (metReportDue && !row.metReport) || Boolean(row.metReport && row.metReport.waStatus !== 'success'),
      mine: Boolean(row.metar?.mine || row.metReport?.mine),
    };
  });
  return { date, metReportReady: Boolean(reports), items };
}

module.exports = { getObserverStatus, getObserverSummary, getObserverLog, reportWindow, reportExpected };
