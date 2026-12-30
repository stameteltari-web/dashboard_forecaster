/**
 * Alarm jam produk (hanya baca, kecuali pengaturan admin). Satu alarm = satu waktu produksi:
 *   { key, product, label, detail, startAt, endAt, link{ path, state? } }
 * Alarm berbunyi di client sejak startAt sampai produknya selesai, di-mute, atau endAt lewat.
 * key unik per waktu, sehingga mute hanya berlaku untuk waktu itu.
 */
const pool = require('../db');
const { getConfig, saveConfig, ALARM_DEFAULTS } = require('./dashboardProductsService');
const { harianCard, mingguanCard, bandaraCard, witaDateStr, utcDateStr, dayOfWeek, MINGGUAN_DAYS } = require('./productionStatusService');
const { clipVersion } = require('./alarmClip');
const { UTC_HOURS, ONE_HOUR_MS } = require('../utils/flightDocSlots');

const MENIT = 60000;
const DAY_MS = 24 * ONE_HOUR_MS;
const AHEAD_MS = 5 * MENIT; // alarm yang segera mulai ikut dikirim agar berbunyi tepat waktu di client
const TAF_SEND_BEFORE_MS = 60 * MENIT; // jam kirim TAF: 60 menit sebelum masa berlaku (SOP 15.c.4)
const LEWOTOBI_MAX_MS = 3 * ONE_HOUR_MS; // setelah itu dianggap memang tidak dimutakhirkan
const JAM = /^([01]\d|2[0-3]):[0-5]\d$/;

const iso = (ms) => new Date(ms).toISOString();
const hm = (ms) => iso(ms).slice(11, 16).replace(':', '.');
const isOpen = (start, end, now) => now >= start - AHEAD_MS && now < end;

/** Pengaturan yang tersimpan, dilengkapi bawaan. */
function getAlarmSettings() {
  const saved = getConfig().alarms || {};
  return Object.fromEntries(Object.entries(ALARM_DEFAULTS).map(([id, def]) => [id, { ...def, ...(saved[id] || {}) }]));
}

function invalid(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

/** Hanya field yang dikenal yang disimpan. Jam kosong = alarm produk itu nonaktif. */
function saveAlarmSettings(body) {
  const next = getAlarmSettings();
  Object.entries(ALARM_DEFAULTS).forEach(([id, def]) => {
    const input = body?.[id];
    if (!input || typeof input !== 'object') return;
    if ('jam' in def && 'jam' in input) {
      const jam = String(input.jam || '').trim();
      if (jam && !JAM.test(jam)) throw invalid('Jam alarm harus berformat JJ:MM.');
      next[id].jam = jam;
    }
    if ('enabled' in def && 'enabled' in input) next[id].enabled = input.enabled === true;
    if ('menit' in def && 'menit' in input) {
      const menit = Number(input.menit);
      if (!Number.isInteger(menit) || menit < 0 || menit > 60) throw invalid('Menit alarm harus bilangan bulat 0 sampai 60.');
      next[id].menit = menit;
    }
  });
  return saveConfig({ alarms: next }).alarms;
}

// ── Harian, Mingguan: dari jam admin (WITA) sampai akhir hari WITA; Bandara sampai akhir hari UTC ──
const DATED = {
  harian: { label: 'Peringatan Dini Harian', path: '/harian', card: harianCard },
  mingguan: { label: 'Prospek Mingguan', path: '/mingguan', card: mingguanCard, days: MINGGUAN_DAYS },
  bandara: { label: 'Peringatan Bandara', path: '/bandara', card: bandaraCard, utc: true },
};

async function datedAlarm(id, { jam }, now) {
  const { label, path, card, days, utc } = DATED[id];
  const today = (utc ? utcDateStr : witaDateStr)(new Date(now));
  if (!JAM.test(jam) || (days && !days.includes(dayOfWeek(today)))) return [];
  const dayStart = Date.parse(`${today}T00:00:00${utc ? 'Z' : '+08:00'}`);
  const end = dayStart + DAY_MS;
  let start = Date.parse(`${today}T${jam}:00+08:00`);
  if (start < dayStart) start += DAY_MS; // jam 00.00–07.59 WITA jatuh di akhir hari UTC
  if (!isOpen(start, end, now)) return [];
  const c = await card(today);
  if (['done', 'sending', 'off'].includes(c.stage)) return [];
  // QC PASS sudah cukup bila produk ini tidak dikirim ke sosmed.
  const sosmedOff = getConfig().productSettings?.[id]?.sosmedEnabled === false;
  if (sosmedOff && ['send', 'sosmed_error', 'sosmed_unconfirmed'].includes(c.stage)) return [];
  return [{
    key: `${id}:${today}:${jam}`, product: id, label,
    detail: `${c.targetLabel} · ${c.stageLabel}`,
    startAt: iso(start), endAt: iso(end),
    // Belum dibuat atau perlu diperbaiki: buka form. Tinggal QC/kirim: tombolnya ada di dashboard.
    link: { path: c.stage === 'empty' ? path : '/' },
  }];
}

// ── TAF WATT: menit sebelum jam kirim, sampai alarm slot berikutnya ──────────
async function tafAlarm({ enabled, menit }, now) {
  if (!enabled) return [];
  const lead = TAF_SEND_BEFORE_MS + menit * MENIT;
  const SLOT_MS = 6 * ONE_HOUR_MS;
  // Slot terakhir yang alarmnya sudah (atau hampir) mulai.
  const slot = Math.floor((now + AHEAD_MS + lead) / SLOT_MS) * SLOT_MS;
  const slots = [slot, slot - SLOT_MS].filter((s) => isOpen(s - lead, s - lead + SLOT_MS, now));
  const found = await Promise.all(slots.map(async (s) => {
    const tanggal = iso(s).slice(0, 10);
    const jam = iso(s).slice(11, 13);
    const { rows } = await pool.query(
      `SELECT EXISTS (SELECT 1 FROM database_taf WHERE tanggal_utc = $1::date AND LPAD(jam_utc::text, 2, '0') = $2)
           OR EXISTS (SELECT 1 FROM audit_logs
                       WHERE action = 'taf.gts_send' AND created_at >= $3::timestamptz
                         AND details->>'icao' = 'WATT' AND details->>'status' = 'success'
                         AND details->>'buletin' LIKE $4) AS ada`,
      [tanggal, jam, iso(s - lead - ONE_HOUR_MS), `% ${tanggal.slice(8)}${jam}/%`]
    );
    if (rows[0].ada) return null;
    const kirim = s - TAF_SEND_BEFORE_MS;
    return {
      key: `taf:${tanggal}_${jam}`, product: 'taf', label: `TAF ${jam}Z`,
      detail: `Kirim ${hm(kirim)}–${hm(kirim + 15 * MENIT)} UTC · Belum ada di Data TAF`,
      startAt: iso(s - lead), endAt: iso(s - lead + SLOT_MS),
      link: { path: '/taf-validator', state: { tafSlot: { tanggal, jam } } },
    };
  }));
  return found.filter(Boolean);
}

// ── Flight Document: menit sebelum jam dokumen, sampai jendela form tutup (+1 jam) ──
async function flightAlarm({ enabled, menit }, now) {
  if (!enabled) return [];
  const midnight = Math.floor(now / DAY_MS) * DAY_MS;
  const slots = [-1, 0, 1]
    .flatMap((d) => UTC_HOURS.map((h) => midnight + d * DAY_MS + Number(h) * ONE_HOUR_MS))
    .filter((s) => isOpen(s - menit * MENIT, s + ONE_HOUR_MS, now));
  const found = await Promise.all(slots.map(async (s) => {
    const tanggal = iso(s).slice(0, 10);
    const jam = iso(s).slice(11, 13);
    const { rows } = await pool.query('SELECT 1 FROM database_flight_doc WHERE tgl_id = $1 AND jam_utc = $2 LIMIT 1', [tanggal, jam]);
    if (rows.length) return null;
    return {
      key: `flight:${tanggal}_${jam}`, product: 'flight', label: `Flight Document ${jam} UTC`,
      detail: `Form tutup ${hm(s + ONE_HOUR_MS)} UTC · Belum dibuat`,
      startAt: iso(s - menit * MENIT), endAt: iso(s + ONE_HOUR_MS),
      link: { path: '/flight-doc' },
    };
  }));
  return found.filter(Boolean);
}

// ── Lewotobi: saat masa berlaku terbitan terakhir habis ──────────────────────
async function lewotobiAlarm({ enabled }, now) {
  if (!enabled) return [];
  const exists = await pool.query("SELECT to_regclass('database_lewotobi') IS NOT NULL AS ok");
  if (!exists.rows[0]?.ok) return [];
  const { rows } = await pool.query(
    `SELECT id, jam_berakhir, to_char(tgl_berakhir, 'YYYY-MM-DD') AS tgl
       FROM database_lewotobi ORDER BY tgl_berakhir DESC, jam_berakhir DESC, id DESC LIMIT 1`
  );
  const last = rows[0];
  const start = last ? Date.parse(`${last.tgl}T${String(last.jam_berakhir).replace('.', ':')}:00+08:00`) : NaN;
  if (!Number.isFinite(start) || !isOpen(start, start + LEWOTOBI_MAX_MS, now)) return [];
  return [{
    key: `lewotobi:${last.id}:${iso(start)}`, product: 'lewotobi', label: 'Info Cuaca Lewotobi',
    detail: `Masa berlaku habis ${last.jam_berakhir} WITA · Perlu pemutakhiran`,
    startAt: iso(start), endAt: iso(start + LEWOTOBI_MAX_MS),
    link: { path: '/lewotobi' },
  }];
}

// ── Bunyi per akun (admin_users.alarm_sound, migration 040) ─────────────────
// Id dan batas volume sama dengan client/src/utils/alarmSound.js.
const SOUND_IDS = ['standar', 'digital', 'bel', 'lembut', 'sirene', 'sendiri'];
const VOLUME_MIN = 30;

/** ready = false sebelum migration 040: client menyimpannya di browser saja. */
async function getAlarmSound(userId) {
  const { rows } = await pool.query(
    "SELECT to_jsonb(u) ? 'alarm_sound' AS ready, to_jsonb(u)->'alarm_sound' AS sound FROM admin_users u WHERE id = $1", [userId]
  );
  return { ready: Boolean(rows[0]?.ready), sound: rows[0]?.sound || null, clip: await clipVersion(userId) };
}

async function saveAlarmSound(userId, body) {
  const bunyi = body?.bunyi;
  const volume = body?.volume;
  if (!SOUND_IDS.includes(bunyi)) throw invalid('Bunyi alarm tidak dikenal.');
  if (!Number.isInteger(volume) || volume < VOLUME_MIN || volume > 100) throw invalid(`Volume alarm harus ${VOLUME_MIN} sampai 100.`);
  const { ready, clip } = await getAlarmSound(userId);
  if (bunyi === 'sendiri' && !clip) throw invalid('Unggah file bunyi lebih dulu.');
  const sound = { bunyi, volume, ...(clip && typeof body.nama === 'string' && body.nama ? { nama: body.nama.slice(0, 60) } : {}) };
  if (ready) await pool.query('UPDATE admin_users SET alarm_sound = $1 WHERE id = $2', [JSON.stringify(sound), userId]);
  return { ready, sound, clip };
}

/** Alarm yang sedang atau segera berbunyi. Produk yang gagal dicek dilewati, yang lain tetap jalan. */
async function getAlarms(now = Date.now()) {
  const s = getAlarmSettings();
  const jobs = [
    ...Object.keys(DATED).map((id) => datedAlarm(id, s[id], now)),
    tafAlarm(s.taf, now), flightAlarm(s.flight, now), lewotobiAlarm(s.lewotobi, now),
  ];
  const settled = await Promise.allSettled(jobs);
  settled.filter((r) => r.status === 'rejected').forEach((r) => console.warn('[alarm]', r.reason?.message));
  return settled.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
    .sort((a, b) => a.startAt.localeCompare(b.startAt));
}

module.exports = { getAlarmSound, saveAlarmSound, getAlarms, getAlarmSettings, saveAlarmSettings };
