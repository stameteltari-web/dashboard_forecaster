/**
 * Parser CSV ekspor GTS (kolom: id, station_wmo_id, station_name, data_timestamp, received_timestamp,
 * sent_timestamp, type_message, ttaaii, cccc, bbb, sandi, status). Kolom "sandi" berisi baris baru
 * di dalam tanda kutip, jadi dibutuhkan parser yang memahami field ber-kutip (RFC 4180).
 */
const REQUIRED_COLUMNS = ['data_timestamp', 'type_message', 'sandi'];

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const src = String(text || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); if (row.some((c) => c !== '')) rows.push(row); }
  return rows;
}

/** "2026-12-12 17:00:00 +0000 UTC" → Date (UTC). */
function parseGtsTimestamp(value) {
  const m = String(value || '').match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?/);
  if (!m) return null;
  return new Date(`${m[1]}T${m[2]}:${m[3]}:${m[4] || '00'}Z`);
}

/**
 * Baca CSV GTS → item seragam dengan payload n8n: { id, tanggal, jam, sandi, received_timestamp, type }.
 * type: filter type_message (mis. 'taf' atau ['metar','speci']).
 */
function readGtsCsv(text, types) {
  const wanted = new Set([].concat(types).map((t) => String(t).toLowerCase()));
  const rows = parseCsv(text);
  if (!rows.length) {
    const err = new Error('File CSV kosong.'); err.statusCode = 400; throw err;
  }
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const missing = REQUIRED_COLUMNS.filter((c) => !header.includes(c));
  if (missing.length) {
    const err = new Error(`Format CSV tidak dikenali: kolom ${missing.join(', ')} tidak ada. Gunakan file ekspor GTS.`);
    err.statusCode = 400; throw err;
  }
  const col = (name) => header.indexOf(name);
  const items = [];
  let otherType = 0;
  let invalid = 0;
  for (const r of rows.slice(1)) {
    const type = String(r[col('type_message')] || '').trim().toLowerCase();
    if (!wanted.has(type)) { otherType++; continue; }
    const ts = parseGtsTimestamp(r[col('data_timestamp')]);
    const sandi = String(r[col('sandi')] || '').trim();
    if (!ts || !sandi) { invalid++; continue; }
    const iso = ts.toISOString();
    items.push({
      id: `${iso.slice(0, 19)}Z`,
      tanggal: iso.slice(0, 10),
      jam: iso.slice(11, 19),
      sandi,
      received_timestamp: col('received_timestamp') >= 0 ? (parseGtsTimestamp(r[col('received_timestamp')])?.toISOString() || '') : '',
      type,
    });
  }
  return { items, otherType, invalid, totalRows: rows.length - 1 };
}

module.exports = { parseCsv, parseGtsTimestamp, readGtsCsv };
