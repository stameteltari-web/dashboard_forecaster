// Arsip Seluruh Produk: gabungan 6 tabel produk + metadata riwayat (product_activity_logs).
// Filter, sort, dan paginasi dikerjakan di SQL (berparameter). GET /api/dashboard lama tidak diubah.
const pool = require('../db');
const dispatchTracker = require('./sosmedDispatchTracker');
const { TABLE_MAP } = require('../utils/tableHelper');
const { periodeLabel } = require('../utils/siaranPersText');
const { enrichInfographicData } = require('../utils/infographicDataEnricher');

const TYPES = ['harian', 'mingguan', 'bandara', 'aerodrome', 'lewotobi', 'siaran-pers', 'flight', 'nowcasting'];
const HMB = ['harian', 'mingguan', 'bandara'];
const TYPE_LABELS = {
  harian: 'Peringatan Dini Harian 3 Hari',
  mingguan: 'Prospek Cuaca Mingguan',
  bandara: 'Prakiraan Cuaca Bandara',
  aerodrome: 'Aerodrome Warning Wind Shear',
  flight: 'Flight Document',
  nowcasting: 'Nowcasting',
  lewotobi: 'Info Cuaca Lewotobi',
  'siaran-pers': 'Siaran Pers',
};
const QC_VALUES = ['NEED QC', 'QC PASS', 'REJECTED', 'REVISION'];
const SORTS = {
  tgl_desc: 'tgl DESC NULLS LAST, row_created_at DESC NULLS LAST, record_key DESC',
  tgl_asc: 'tgl ASC NULLS LAST, row_created_at ASC NULLS LAST, record_key ASC',
  edited_desc: 'edited_at DESC NULLS LAST, tgl DESC NULLS LAST, record_key DESC',
  edited_asc: 'edited_at ASC NULLS LAST, tgl DESC NULLS LAST, record_key DESC',
};

// Satu SELECT per tabel dengan kolom seragam. Teks search_text memuat isi yang bisa dicari.
const BASE_SQL = `
  SELECT 'harian'::text AS type, to_char(tgl_id, 'YYYY-MM-DD') AS record_key, tgl_id AS tgl,
         created_at AS row_created_at, forecaster, ''::text AS verifikator,
         status_qc, status_sosmed, NULL::text AS lifecycle, pdf_file_path, NULL::text AS doc_key, '{}'::jsonb AS extra,
         concat_ws(' ', forecaster, day1_waspada, day1_siaga, day1_awas, day1_angin, day2_waspada, day2_siaga,
           day2_awas, day2_angin, day3_waspada, day3_siaga, day3_awas, day3_angin, dinamika_atmosfer, himbauan,
           CASE WHEN concat(day1_waspada, day2_waspada, day3_waspada) ~ '[A-Za-z]' THEN 'Waspada' END,
           CASE WHEN concat(day1_siaga, day2_siaga, day3_siaga) ~ '[A-Za-z]' THEN 'Siaga' END,
           CASE WHEN concat(day1_awas, day2_awas, day3_awas) ~ '[A-Za-z]' THEN 'Awas' END,
           CASE WHEN concat(day1_angin, day2_angin, day3_angin) ~ '[A-Za-z]' THEN 'Angin Kencang' END) AS search_text
    FROM database_harian WHERE tgl_id IS NOT NULL
  UNION ALL
  SELECT 'mingguan', to_char(tgl_id, 'YYYY-MM-DD'), tgl_id, created_at, forecaster, '',
         status_qc, status_sosmed, NULL, pdf_file_path, NULL, '{}'::jsonb,
         concat_ws(' ', forecaster, pantauan, timor_p1, timor_p2, rote_p1, rote_p2, sabu_p1, sabu_p2, flores_p1,
           flores_p2, adsole_p1, adsole_p2, alpan_p1, alpan_p2, sumba_p1, sumba_p2, peringatan)
    FROM database_prospek WHERE tgl_id IS NOT NULL
  UNION ALL
  SELECT 'bandara', to_char(tgl_id, 'YYYY-MM-DD'), tgl_id, created_at, forecaster, '',
         status_qc, status_sosmed, NULL, pdf_file_path, NULL, '{}'::jsonb,
         concat_ws(' ', forecaster, peringatan, raw_json::text)
    FROM database_bandara WHERE tgl_id IS NOT NULL
  UNION ALL
  SELECT 'aerodrome', id::text, tgl_utc, created_at, forecaster, COALESCE(verifikator, ''),
         NULL, NULL, status, pdf_file_path, NULL,
         jsonb_build_object('warningType', warning_type, 'actionType', action_type, 'seqNo', seq_no),
         concat_ws(' ', forecaster, verifikator, icao_message, narrative_text, warning_type, action_type,
           CASE WHEN warning_type = 'WS_WRNG' THEN 'WS WRNG wind shear' ELSE 'AD WRNG' END)
    FROM database_aerodrome_warnings
  UNION ALL
  SELECT 'flight', id::text, tgl_id, created_at, forecaster, COALESCE(shift_leader, ''),
         NULL, NULL, NULL, pdf_file_path, doc_key,
         jsonb_build_object('jamUtc', jam_utc, 'flightNumber', flight_number, 'routeFrom', route_from, 'validDeparture', valid_departure),
         concat_ws(' ', forecaster, shift_leader, flight_number, route_from, jam_utc, taf_barat, taf_timur, sigmet)
    FROM database_flight_doc
  UNION ALL
  SELECT 'nowcasting', id::text, tgl_id, created_at, forecaster, COALESCE(verifikator, ''),
         status_qc, status_sosmed, NULL, NULL, NULL,
         jsonb_build_object('productMode', product_mode, 'wilayah', wilayah, 'fenomena', fenomena,
           'jamBerlaku', jam_berlaku, 'jamBerakhir', jam_berakhir, 'zonaWaktu', zona_waktu),
         concat_ws(' ', forecaster, verifikator, wilayah, fenomena)
    FROM database_nowcasting
`;

// Info Cuaca Lewotobi (migration 034) — hanya digabung bila tabelnya sudah ada.
// status_sosmed dibaca lewat to_jsonb supaya query tetap jalan sebelum migration 038 (hasilnya NULL).
const LEWOTOBI_SQL = `
  UNION ALL
  SELECT 'lewotobi', id::text, tgl_id, created_at, forecaster, '',
         status_qc, to_jsonb(lw)->>'status_sosmed', NULL, pdf_file_path, NULL,
         jsonb_build_object('mode', mode, 'jamMulai', jam_mulai, 'jamBerakhir', jam_berakhir,
           'level', input_json->>'level', 'cuaca', input_json->>'cuacaText',
           'kecamatan', COALESCE(input_json->'kecamatan', '[]'::jsonb)),
         concat_ws(' ', forecaster, narasi, dampak, 'Lewotobi', CASE WHEN mode = 'PD' THEN 'Cuaca Buruk PD ' || COALESCE(input_json->>'level', '') ELSE 'Normal' END)
    FROM database_lewotobi lw
`;

// Siaran Pers (migration 044) — hanya digabung bila tabelnya sudah ada.
const SIARAN_SQL = `
  UNION ALL
  SELECT 'siaran-pers', id::text, tgl_id, created_at, forecaster, '',
         status_qc, status_sosmed, NULL, NULL, NULL,
         jsonb_build_object('jenis', jenis, 'judul', judul, 'nomor', nomor,
           'mulai', to_char(periode_mulai, 'YYYY-MM-DD'), 'akhir', to_char(periode_akhir, 'YYYY-MM-DD')),
         concat_ws(' ', forecaster, jenis, judul, nomor, isi_json->>'analisis', isi_json->>'pdPoin')
    FROM database_siaran_pers
`;

/** has = { lw, sp }: tabel opsional yang sudah ada. */
function baseSql(has) {
  return BASE_SQL + (has.lw ? LEWOTOBI_SQL : '') + (has.sp ? SIARAN_SQL : '');
}

const PAL_JOIN = `
  LEFT JOIN LATERAL (
    SELECT p.user_id, p.user_name, p.created_at FROM product_activity_logs p
     WHERE p.product_type = b.type AND p.record_key = b.record_key AND p.activity = 'create'
     ORDER BY p.created_at DESC, p.id DESC LIMIT 1
  ) c ON TRUE
  LEFT JOIN LATERAL (
    SELECT p.user_id, p.user_name, p.created_at FROM product_activity_logs p
     WHERE p.product_type = b.type AND p.record_key = b.record_key AND p.activity = 'update'
     ORDER BY p.created_at DESC, p.id DESC LIMIT 1
  ) e ON TRUE`;

const NO_PAL_JOIN = `
  LEFT JOIN LATERAL (SELECT NULL::int AS user_id, NULL::text AS user_name, NULL::timestamptz AS created_at) c ON TRUE
  LEFT JOIN LATERAL (SELECT NULL::int AS user_id, NULL::text AS user_name, NULL::timestamptz AS created_at) e ON TRUE`;

async function optionalTables() {
  const { rows } = await pool.query("SELECT to_regclass('database_lewotobi') IS NOT NULL AS lw, to_regclass('database_siaran_pers') IS NOT NULL AS sp");
  return rows[0];
}

async function activityTableExists() {
  const { rows } = await pool.query("SELECT to_regclass('product_activity_logs') IS NOT NULL AS ok");
  return rows[0]?.ok === true;
}

// Kolom terolah: status dokumen dipisah dari status QC; 'Sending' tanpa proses aktif → Belum Dikonfirmasi.

/**
 * Ringkasan Flight Doc: rute & nomor penerbangan bisa sangat panjang
 * (puluhan nomor), jadi tabel hanya menampilkan asal, jumlah tujuan,
 * jumlah penerbangan, dan jam berlaku. Teks lengkap untuk tooltip.
 */
function flightSummary(x) {
  const route = String(x.routeFrom || '').trim();
  const flights = String(x.flightNumber || '').split(/[,;\n]+/).map((v) => v.trim()).filter(Boolean);
  const m = route.match(/^\s*([A-Z]{3,4})\s+TO\s+(.+)$/i);
  const parts = [];
  if (m) {
    const dests = m[2].split(/[\/,]+/).map((v) => v.trim()).filter(Boolean);
    parts.push(dests.length > 1 ? `${m[1].toUpperCase()} → ${dests.length} tujuan` : `${m[1].toUpperCase()} → ${dests[0] || ''}`);
  } else if (route) {
    parts.push(route.length > 40 ? `${route.slice(0, 40)}…` : route);
  }
  if (flights.length) parts.push(flights.length > 1 ? `${flights.length} penerbangan` : flights[0]);
  if (x.validDeparture) {
    const dep = String(x.validDeparture);
    const hasUtc = /UTC/i.test(dep);
    const range = dep.replace(/\s*UTC\s*/gi, ' ').trim().replace(/\s+TO\s+/i, '–');
    parts.push(`Berangkat ${range}${hasUtc ? ' UTC' : ''}`);
  }
  const full = [route && `Rute: ${route}`, flights.length && `Penerbangan: ${flights.join(', ')}`, x.validDeparture && `Berlaku berangkat: ${x.validDeparture}`]
    .filter(Boolean).join('\n');
  return { short: parts.join(' · '), full };
}

function enrichedSql(hasPal, has) {
  return `
    WITH b AS (${baseSql(has)}),
    a AS (
      SELECT b.*,
        c.user_id AS created_uid, c.user_name AS created_name, c.created_at AS created_evt_at,
        e.user_id AS edited_uid, e.user_name AS edited_name, e.created_at AS edited_at,
        CASE
          WHEN b.type = 'aerodrome' THEN COALESCE(b.lifecycle, 'ACTIVE')
          WHEN b.type = 'flight' OR (b.type = 'lewotobi' AND b.extra->>'mode' <> 'PD') THEN CASE WHEN COALESCE(b.pdf_file_path, '') <> '' THEN 'PDF SIAP' ELSE 'TERSIMPAN' END
          WHEN b.status_sosmed = 'Sending' AND NOT ((b.type || ':' || b.record_key) = ANY($1::text[])) THEN 'Belum Dikonfirmasi'
          ELSE COALESCE(b.status_sosmed, 'Belum Terkirim')
        END AS doc_status,
        CASE WHEN b.type IN ('aerodrome', 'flight') THEN NULL ELSE COALESCE(b.status_qc, 'NEED QC') END AS qc_status
      FROM b ${hasPal ? PAL_JOIN : NO_PAL_JOIN}
    )`;
}

/** Susun klausa WHERE dari filter. Param $1 = kunci kirim sosmed aktif. */
function buildWhere(f, { includeType = true } = {}) {
  const params = [dispatchTracker.activeKeys()];
  const where = [];
  const add = (sql, value) => { params.push(value); where.push(sql.replace(/\?/g, `$${params.length}`)); };

  if (includeType && f.type && TYPES.includes(f.type)) add('type = ?', f.type);
  if (f.from) add('tgl >= ?::date', f.from);
  if (f.to) add('tgl <= ?::date', f.to);
  if (f.createdBy) add('created_uid = ?::int', f.createdBy);
  if (f.editedBy) add('edited_uid = ?::int', f.editedBy);
  if (f.forecaster) add('UPPER(TRIM(forecaster)) = UPPER(TRIM(?))', f.forecaster);
  if (f.qc && QC_VALUES.includes(f.qc)) add('qc_status = ?', f.qc);
  if (f.doc) add('doc_status = ?', f.doc);
  if (f.q) {
    const labelCase = Object.entries(TYPE_LABELS)
      .map(([t, l]) => `WHEN '${t}' THEN '${l}'`).join(' ');
    add(`concat_ws(' ', CASE type ${labelCase} END, record_key, to_char(tgl, 'DD-MM-YYYY'), to_char(tgl, 'DD/MM/YYYY'),
          search_text, created_name, edited_name, doc_status, qc_status) ILIKE ?`, `%${f.q}%`);
  }
  return { params, clause: where.length ? `WHERE ${where.join(' AND ')}` : '' };
}

function parseFilters(query = {}) {
  const str = (v, max = 100) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const date = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(str(v)) ? str(v) : '');
  const int = (v) => (/^\d+$/.test(str(v)) ? str(v) : '');
  const pageSize = Math.min(100, Math.max(1, parseInt(query.pageSize, 10) || 10));
  return {
    type: TYPES.includes(query.type) ? query.type : '',
    q: str(query.q),
    from: date(query.from),
    to: date(query.to),
    createdBy: int(query.createdBy),
    editedBy: int(query.editedBy),
    forecaster: str(query.forecaster, 255),
    qc: str(query.qc, 20),
    doc: str(query.doc, 40),
    sort: SORTS[query.sort] ? query.sort : 'tgl_desc',
    page: Math.max(1, parseInt(query.page, 10) || 1),
    pageSize,
  };
}

// ── Ringkasan informatif per produk (dari olahan infografis yang sudah ada) ──
const LEVEL_LABEL = { waspada: 'Waspada', siaga: 'Siaga', awas: 'Awas', angin: 'Angin Kencang' };

function summarizeHarian(row) {
  const c = enrichInfographicData('harian', row);
  const totals = {};
  Object.keys(LEVEL_LABEL).forEach((lvl) => {
    totals[lvl] = new Set(c.days.flatMap((d) => d.levels[lvl].list)).size;
  });
  const parts = Object.keys(LEVEL_LABEL).filter((l) => totals[l] > 0).map((l) => `${LEVEL_LABEL[l]} ${totals[l]}`);
  const short = parts.length
    ? `${c.periode_label_title} · ${parts.join(', ')} kab/kota`
    : `${c.periode_label_title} · Tidak ada peringatan dini`;
  const full = [
    `Periode ${c.periode_label_title}`,
    ...c.days.map((d) => {
      const lv = Object.keys(LEVEL_LABEL).filter((l) => d.levels[l].count > 0)
        .map((l) => `${LEVEL_LABEL[l]}: ${d.levels[l].short_list.join(', ')}`);
      return `${d.label}: ${lv.length ? lv.join('; ') : 'tidak ada peringatan'}`;
    }),
  ].join('\n');
  return { short, full };
}

function summarizeMingguan(row) {
  const c = enrichInfographicData('mingguan', row);
  const per = c.periods.map((p, i) => `P-${i === 0 ? 'I' : 'II'}: ${p.rain_islands_count}/7 wilayah berpotensi hujan`);
  const short = `${c.periode_label_title} · ${per.join(', ')}`;
  const full = [
    `Periode ${c.periode_label_title}`,
    ...c.periods.map((p) => `${p.label}: ${p.islands.filter((it) => it.berpotensi).map((it) => it.label).join(', ') || 'tidak ada potensi hujan'}`),
    ...(c.peringatan_list.length ? [`Peringatan: ${c.peringatan_list.join(' ')}`] : []),
  ].join('\n');
  return { short, full };
}

function summarizeBandara(row) {
  const c = enrichInfographicData('bandara', row);
  if (c.legacy || !Array.isArray(c.periods)) return { short: 'Prakiraan Cuaca Bandara El Tari', full: '' };
  if (c.all_empty) return { short: 'Prakiraan belum diisi', full: '' };
  const rain = c.periods.filter((p) => p.has_rain).map((p) => p.label.toLowerCase());
  const short = rain.length ? `Potensi hujan: ${rain.join(', ')}` : 'NOSIG (tanpa potensi hujan)';
  const full = [
    c.tgl_label,
    ...c.periods.map((p) => `${p.label} (${p.jam}): ${p.cuaca_text || '-'}; ${p.hujan_text || '-'}`),
    ...(c.peringatan_list.length ? [`Peringatan: ${c.peringatan_list.join(' ')}`] : []),
  ].join('\n');
  return { short: c.peringatan_list.length ? `${short} · ${c.peringatan_list[0]}` : short, full };
}

const SUMMARIZERS = { harian: summarizeHarian, mingguan: summarizeMingguan, bandara: summarizeBandara };

async function loadSummaries(items) {
  const out = new Map();
  await Promise.all(HMB.map(async (type) => {
    const keys = items.filter((it) => it.type === type).map((it) => it.record_key);
    if (!keys.length) return;
    const { rows } = await pool.query(
      `SELECT *, to_char(tgl_id, 'YYYY-MM-DD') AS tgl_key FROM ${TABLE_MAP[type]} WHERE tgl_id = ANY($1::date[])`,
      [keys]
    );
    rows.forEach((r) => {
      try {
        out.set(`${type}:${r.tgl_key}`, SUMMARIZERS[type](r));
      } catch {
        // Data rusak: ringkasan default.
      }
    });
  }));
  return out;
}

// Bentuk item mengikuti GET /api/dashboard agar aksi lama (preview, PDF, QC, sosmed) tetap bekerja.
/** Masa berlaku terbitan sudah lewat? Jam berakhir <= jam mulai berarti melewati tengah malam (durasi maks. 3 jam). */
function lewotobiExpired(tgl, { jamMulai, jamBerakhir }) {
  const end = Date.parse(`${tgl}T${String(jamBerakhir).replace('.', ':')}:00+08:00`);
  return end + (jamBerakhir <= jamMulai ? 86400000 : 0) <= Date.now();
}

function toItem(r, summaries) {
  const x = r.extra || {};
  // Kirim sosmed: Harian/Mingguan/Bandara, Siaran Pers, dan Lewotobi Cuaca Buruk (PD).
  const canPublish = HMB.includes(r.type) || r.type === 'siaran-pers' || (r.type === 'lewotobi' && x.mode === 'PD');
  const base = {
    id: `${r.type}_${r.record_key}`,
    recordKey: r.record_key,
    recordId: HMB.includes(r.type) ? r.record_key : Number(r.record_key),
    type: r.type,
    typeLabel: TYPE_LABELS[r.type],
    tglId: r.tgl_key,
    forecaster: r.forecaster || '-',
    verifikator: r.verifikator || '',
    statusQC: r.qc_status,
    docStatus: r.doc_status,
    canPublish,
    expired: r.type === 'lewotobi' && lewotobiExpired(r.tgl_key, x),
    statusSosmed: canPublish || r.type === 'nowcasting' ? r.doc_status : '-',
    lifecycleStatus: r.type === 'aerodrome' || r.type === 'flight' ? r.doc_status : r.qc_status,
    pdfUrl: null,
    hasInfographic: false,
    createdBy: r.created_name
      ? { id: r.created_uid, name: r.created_name, at: r.created_evt_at, legacy: false }
      : { id: null, name: r.forecaster || '-', at: r.row_created_at, legacy: true },
    lastEdited: r.edited_name ? { id: r.edited_uid, name: r.edited_name, at: r.edited_at } : null,
  };

  if (HMB.includes(r.type)) {
    const s = summaries.get(`${r.type}:${r.record_key}`);
    base.subType = { harian: 'Harian (3 Hari)', mingguan: 'Prospek Mingguan', bandara: 'Bandara (H+1)' }[r.type];
    base.summary = s?.short || TYPE_LABELS[r.type];
    base.summaryFull = s?.full || '';
    base.pdfUrl = r.pdf_file_path || null;
  } else if (r.type === 'aerodrome') {
    base.subType = `${x.warningType === 'WS_WRNG' ? 'WS WRNG' : 'AD WRNG'} #${x.seqNo}${x.actionType === 'CANCEL' ? ' (CNL)' : ''}`;
    base.summary = r.icao || '';
    base.pdfUrl = r.pdf_file_path ? `/api/aerodrome/${r.record_key}/pdf` : null;
  } else if (r.type === 'flight') {
    base.subType = `Flight ${x.jamUtc} UTC`;
    base.docKey = r.doc_key;
    base.jamUtc = x.jamUtc;
    const fs = flightSummary(x);
    base.summary = fs.short;
    base.summaryFull = fs.full;
    base.pdfUrl = r.pdf_file_path ? `/api/flight-doc/${encodeURIComponent(r.doc_key)}/pdf` : null;
  } else if (r.type === 'nowcasting') {
    base.subType = `Nowcasting${x.productMode === 'UPDATE' ? ' (UPD)' : ''}`;
    base.summary = `${x.fenomena} (${x.jamBerlaku}-${x.jamBerakhir} ${x.zonaWaktu}) • ${x.wilayah}`;
    base.hasInfographic = true;
  } else if (r.type === 'lewotobi') {
    const kec = Array.isArray(x.kecamatan) ? x.kecamatan : [];
    base.subType = `${x.jamMulai}–${x.jamBerakhir} WITA`;
    base.summary = x.mode === 'PD'
      ? `Cuaca Buruk (PD ${x.level || ''}) · ${kec.length} kecamatan`
      : `Normal · ${x.cuaca || 'kondisi cuaca'}`;
    base.summaryFull = kec.length ? `Kecamatan: ${kec.join(', ')}` : '';
    base.pdfUrl = r.pdf_file_path ? `/api/lewotobi/${r.record_key}/pdf` : null;
  } else if (r.type === 'siaran-pers') {
    base.subType = x.jenis === 'PRESS RELEASE' ? 'Press Release' : 'Siaran Pers';
    base.summary = `${x.judul} · ${periodeLabel(x.mulai, x.akhir)}`;
    base.summaryFull = [x.jenis, x.judul, x.nomor && `Nomor: ${x.nomor}`].filter(Boolean).join('\n');
    base.pdfUrl = `/api/siaran-pers/${r.record_key}/pdf`;
  }
  return base;
}

/** Daftar arsip terpaginasi + jumlah per kategori + daftar user untuk filter. */
async function listArchive(query, { limitOverride } = {}) {
  const f = parseFilters(query);
  const [hasPal, has] = await Promise.all([activityTableExists(), optionalTables()]);
  const head = enrichedSql(hasPal, has);

  const main = buildWhere(f);
  const limit = limitOverride || f.pageSize;
  const offset = limitOverride ? 0 : (f.page - 1) * f.pageSize;
  const pageSql = `${head}
    SELECT a.*, to_char(a.tgl, 'YYYY-MM-DD') AS tgl_key,
      (SELECT icao_message FROM database_aerodrome_warnings w WHERE a.type = 'aerodrome' AND w.id::text = a.record_key) AS icao,
      COUNT(*) OVER() AS total_count
    FROM a ${main.clause}
    ORDER BY ${SORTS[f.sort]}
    LIMIT ${Number(limit)} OFFSET ${Number(offset)}`;

  const countFilter = buildWhere(f, { includeType: false });
  const countSql = `${head} SELECT type, COUNT(*)::int AS n FROM a ${countFilter.clause} GROUP BY type`;

  const usersSql = hasPal
    ? `SELECT DISTINCT ON (p.user_id) p.user_id AS id, COALESCE(u.display_name, u.username, p.user_name) AS name
         FROM product_activity_logs p LEFT JOIN admin_users u ON u.id = p.user_id
        WHERE p.user_id IS NOT NULL ORDER BY p.user_id, p.created_at DESC`
    : 'SELECT NULL::int AS id, NULL::text AS name WHERE FALSE';
  const forecastersSql = `SELECT DISTINCT TRIM(forecaster) AS name FROM (${baseSql(has)}) b
    WHERE COALESCE(TRIM(forecaster), '') NOT IN ('', '-') ORDER BY 1`;

  const [pageRes, countRes, usersRes, fcRes, infoRes] = await Promise.all([
    pool.query(pageSql, main.params),
    pool.query(countSql, countFilter.params),
    pool.query(usersSql),
    pool.query(forecastersSql),
    pool.query('SELECT form_id, COUNT(*)::int AS n FROM infographic_templates WHERE is_active = TRUE GROUP BY form_id'),
  ]);

  const infoMap = new Map(infoRes.rows.map((r) => [r.form_id, r.n]));
  const summaries = await loadSummaries(pageRes.rows);
  const items = pageRes.rows.map((r) => {
    const it = toItem(r, summaries);
    if (r.type !== 'nowcasting') it.hasInfographic = (infoMap.get(r.type) || 0) > 0;
    // Info Cuaca Lewotobi mode Normal tidak dibuatkan infografis.
    if (r.type === 'lewotobi' && r.extra?.mode !== 'PD') it.hasInfographic = false;
    return it;
  });

  const counts = { Semua: 0 };
  TYPES.forEach((t) => { counts[t] = 0; });
  countRes.rows.forEach((r) => { counts[r.type] = r.n; counts.Semua += r.n; });
  const users = usersRes.rows.map((u) => ({ id: u.id, name: u.name })).sort((a, b) => String(a.name).localeCompare(String(b.name)));

  return {
    items,
    total: Number(pageRes.rows[0]?.total_count || 0),
    page: f.page,
    pageSize: f.pageSize,
    sort: f.sort,
    counts,
    users,
    forecasters: fcRes.rows.map((r) => r.name),
    historyEnabled: hasPal,
  };
}

/** Riwayat & daftar versi satu record. */
async function getHistory(type, key) {
  if (!TYPES.includes(type)) {
    const err = new Error('Jenis produk tidak dikenal');
    err.statusCode = 400;
    throw err;
  }
  if (!(await activityTableExists())) return { activities: [], versions: [], historyEnabled: false };
  const { rows } = await pool.query(
    `SELECT id, activity, user_id, user_name, description, details, version_no, source, created_at,
            (snapshot IS NOT NULL) AS has_snapshot
       FROM product_activity_logs
      WHERE product_type = $1 AND record_key = $2
      ORDER BY created_at DESC, id DESC`,
    [type, String(key)]
  );
  const versionRows = rows.filter((r) => r.activity === 'create' || r.activity === 'update');
  const latestNo = versionRows.reduce((m, r) => Math.max(m, r.version_no || 0), 0);
  return {
    historyEnabled: true,
    activities: rows.map((r) => ({
      id: r.id,
      activity: r.activity,
      user: r.user_name || 'Sistem',
      userId: r.user_id,
      description: r.description || '',
      details: r.details || {},
      source: r.source,
      at: r.created_at,
    })),
    versions: versionRows.map((r) => ({
      versionNo: r.version_no,
      activity: r.activity,
      user: r.user_name || 'Sistem',
      at: r.created_at,
      hasSnapshot: r.has_snapshot,
      source: r.source,
      isLatest: r.version_no === latestNo,
    })),
  };
}

async function getVersion(type, key, versionNo) {
  if (!TYPES.includes(type) || !Number.isInteger(versionNo) || versionNo < 1) {
    const err = new Error('Parameter versi tidak valid');
    err.statusCode = 400;
    throw err;
  }
  const { rows } = await pool.query(
    `SELECT version_no, activity, user_name, created_at, snapshot, source
       FROM product_activity_logs
      WHERE product_type = $1 AND record_key = $2 AND version_no = $3 AND activity IN ('create','update')
      ORDER BY created_at DESC LIMIT 1`,
    [type, String(key), versionNo]
  );
  if (!rows.length) {
    const err = new Error('Versi tidak ditemukan');
    err.statusCode = 404;
    throw err;
  }
  const r = rows[0];
  return { versionNo: r.version_no, activity: r.activity, user: r.user_name, at: r.created_at, source: r.source, snapshot: r.snapshot };
}

/** Pastikan record ada (untuk pencatatan aktivitas dari client). */
async function recordExists(type, key) {
  if (!TYPES.includes(type)) return false;
  const table = TABLE_MAP[type];
  if (HMB.includes(type)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(key))) return false;
    const { rowCount } = await pool.query(`SELECT 1 FROM ${table} WHERE tgl_id = $1`, [key]);
    return rowCount > 0;
  }
  if (!/^\d+$/.test(String(key))) return false;
  const { rowCount } = await pool.query(`SELECT 1 FROM ${table} WHERE id = $1`, [Number(key)]);
  return rowCount > 0;
}

// CSV (UTF-8 BOM, pemisah ';' agar langsung terbuka rapi di Excel lokal Indonesia).
function toCsv(items) {
  const fmt = (d) => (d ? new Date(d).toLocaleString('id-ID', { timeZone: 'Asia/Makassar', hour12: false }) : '');
  const esc = (v) => {
    const s = String(v ?? '');
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ['Produk', 'Jenis', 'Tanggal', 'Ringkasan', 'Forecaster', 'Dibuat Oleh', 'Waktu Dibuat (WITA)',
    'Terakhir Diedit Oleh', 'Waktu Edit (WITA)', 'Status QC', 'Status Dokumen'];
  const lines = items.map((it) => [
    it.typeLabel, it.subType, it.tglId, (it.summaryFull || it.summary || '').replace(/\n/g, ' | '), it.forecaster,
    it.createdBy?.legacy ? `${it.createdBy.name} (data lama)` : it.createdBy?.name, fmt(it.createdBy?.at),
    it.lastEdited?.name || 'Belum pernah diedit', fmt(it.lastEdited?.at),
    it.statusQC || 'Tidak berlaku', it.docStatus,
  ].map(esc).join(';'));
  return `﻿${header.join(';')}\r\n${lines.join('\r\n')}\r\n`;
}

module.exports = { listArchive, getHistory, getVersion, recordExists, toCsv, TYPES };
