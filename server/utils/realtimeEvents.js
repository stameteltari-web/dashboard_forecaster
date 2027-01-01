// Penghubung perubahan data → hub realtime. Tidak pernah menggagalkan aksi utama.
const hub = require('../services/realtimeHub');

const CID = /^[a-z0-9]{8,40}$/;

function clientIdOf(req) {
  const cid = req?.get?.('x-client-id');
  return CID.test(cid || '') ? cid : null;
}

function byOf(req) {
  const u = req?.user;
  return u?.id ? { id: u.id, name: u.display_name || u.username || 'Pengguna' } : null;
}

function dateKey(value) {
  if (value instanceof Date) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
  }
  return String(value ?? '').slice(0, 10);
}

/** Kunci tanggal/jam yang sama dengan yang dipakai form di client (hooks/useEditPresence). */
function formKeyOf(type, row, key) {
  if (['harian', 'mingguan', 'bandara'].includes(type)) return dateKey(row ? row.tgl_id : key);
  if (type === 'siaran-pers') return String(row ? row.id : key);
  if (!row) return null;
  if (type === 'flight') return `${dateKey(row.tgl_id)}_${row.jam_utc}`;
  if (type === 'lewotobi') return `${dateKey(row.tgl_id)}_${row.jam_mulai}`;
  if (type === 'aerodrome') return `${dateKey(row.tgl_utc)}_${row.warning_type}`;
  return null;
}

/** Dipanggil recordActivity untuk setiap aktivitas produk. */
function publishProduct(req, { type, row, key, activity }) {
  if (activity === 'download') return;
  try {
    hub.publish({ topic: 'produk', form: type, kunci: formKeyOf(type, row, key), activity, cid: clientIdOf(req), by: byOf(req) });
  } catch (err) {
    console.warn('[realtime] skipped:', err.message);
  }
}

// Route yang tidak lewat recordActivity: diberitahukan setelah respons berhasil.
const ROUTE_TOPICS = [
  [/^\/api\/(taf-db|taf-validator\/send-gts)(\/|$)/, 'taf'],
  [/^\/api\/(metar-db|metar-doc\/pdf|metar-validator\/send-gts|met-report\/(saved|send-wa))(\/|$)/, 'metar'],
  [/^\/api\/(shift-swaps|schedules)(\/|$)/, 'jadwal'],
  [/^\/api\/(logbook|quicklinks)(\/|$)/, 'konten'],
  [/^\/api\/(dashboard-products|alarms\/settings|webhook\/callback|sosmed\/(send|status|resume|callback|finalize))(\/|$)/, 'produk'],
];

function realtimeMiddleware(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const topic = ROUTE_TOPICS.find(([re]) => re.test(req.path))?.[1];
  if (topic) {
    res.on('finish', () => {
      if (res.statusCode < 400) hub.publish({ topic, cid: clientIdOf(req), by: byOf(req) });
    });
  }
  return next();
}

module.exports = { CID, publishProduct, realtimeMiddleware };
