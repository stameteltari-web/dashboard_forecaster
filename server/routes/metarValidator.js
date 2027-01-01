/**
 * METAR Validator — memeriksa sandi tanpa menyimpan; POST /send-gts mengirim buletinnya ke GTS lewat webhook n8n.
 * Laporan sebelumnya diambil dari Data METAR (hanya WATT).
 */
const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const { metarRelation } = require('../services/metarVersions');
const { handleRouteError } = require('../utils/security');
const { validateMetar, applyMetarContext } = require('../utils/metarValidator');
const { sendBulletin, respondGtsError, httpError } = require('../services/gtsService');

const MAX_LEN = 2000;
const HOUR = 3600000;
const SLOT = HOUR / 2; // METAR WATT tiap 30 menit

// POST /api/metar-validator/validate
router.post('/validate', requireAuth, async (req, res) => {
  try {
    const { sandi, refDate } = req.body || {};
    if (typeof sandi !== 'string' || !sandi.trim()) return res.status(400).json({ status: 'error', error: 'Sandi METAR wajib diisi.' });
    if (sandi.length > MAX_LEN) return res.status(400).json({ status: 'error', error: `Sandi terlalu panjang (maks. ${MAX_LEN} karakter).` });
    const nowMs = Date.now();
    let refMs = nowMs;
    if (refDate != null && refDate !== '') {
      refMs = /^\d{4}-\d{2}-\d{2}$/.test(refDate) ? Date.parse(`${refDate}T12:00:00Z`) : NaN;
      if (!Number.isFinite(refMs)) return res.status(400).json({ status: 'error', error: 'Tanggal acuan harus berformat YYYY-MM-DD.' });
    }

    const result = validateMetar(sandi, { nowMs, refMs });
    const P = result.parsed;
    let stale = false; let expectedIso = null;
    if (P?.icao === 'WATT' && P.obsMs != null) {
      const { rows } = await pool.query(
        `SELECT sandi_metar, observed_at FROM ${await metarRelation({ withSpeci: true })} m
          WHERE station_icao = 'WATT' AND observed_at BETWEEN $1 AND $2
          ORDER BY observed_at DESC, updated_at DESC NULLS LAST, id DESC LIMIT 20`,
        [new Date(P.obsMs - 3 * HOUR), new Date(P.obsMs)]
      );
      const items = rows.map((r) => ({ sandi: r.sandi_metar.trim(), observedAt: new Date(r.observed_at).toISOString(), ms: +new Date(r.observed_at) }));
      const strip = (x) => (x ? { sandi: x.sandi, observedAt: x.observedAt } : null);
      const previous = items.find((x) => x.ms < P.obsMs);
      applyMetarContext(result, { previous: strip(previous), sameTime: strip(items.find((x) => x.ms === P.obsMs)) });
      // METAR rutin tepat sebelum laporan ini yang seharusnya sudah ada
      const expected = (Math.ceil(P.obsMs / SLOT) - 1) * SLOT;
      expectedIso = new Date(expected).toISOString();
      stale = (!previous || previous.ms < expected) && Math.abs(nowMs - P.obsMs) <= 3 * HOUR;
    }

    res.json({
      status: 'ok',
      issues: result.issues,
      passed: result.passed,
      summary: result.summary,
      tokens: result.tokens.map(({ i, start, end, role, level }) => ({ i, start, end, role, level })),
      parsed: P ? { jenis: P.jenis, cor: P.cor, auto: P.auto, nil: P.nil, icao: P.icao, obsIso: P.obsMs != null ? new Date(P.obsMs).toISOString() : null } : null,
      trend: result.trend,
      normalized: result.normalized,
      translation: result.translation,
      bulletin: result.bulletin,
      context: { previous: result.context?.previous || null, sameTime: result.context?.sameTime || null, expectedIso, stale },
    });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memvalidasi METAR');
  }
});

// POST /api/metar-validator/send-gts — { sandi, bbb, allowErrors, force }
// Buletin dirangkai ulang di server dari hasil validasi, bukan dari teks buletin kiriman browser.
router.post('/send-gts', requireAuth, async (req, res) => {
  try {
    const b = req.body || {};
    const sandi = typeof b.sandi === 'string' ? b.sandi : '';
    if (sandi.length > MAX_LEN) throw httpError(400, `Sandi terlalu panjang (maks. ${MAX_LEN} karakter).`);
    const bbb = String(b.bbb || '').toUpperCase();
    if (bbb && !/^(CC|RR)[A-X]$/.test(bbb)) throw httpError(400, 'Kelompok BBB tidak valid.');
    const nowMs = Date.now();
    const r = validateMetar(sandi, { nowMs, refMs: nowMs });
    if (!r.bulletin) throw httpError(400, 'Sandi belum lengkap: heading buletin tidak bisa dibuat.');
    const P = r.parsed;
    if (P.obsMs > nowMs + SLOT) throw httpError(400, 'Jam pengamatan pada sandi masih lebih dari 30 menit lagi.');
    if (P.obsMs < nowMs - 24 * HOUR) throw httpError(400, 'Jam pengamatan pada sandi sudah lebih dari 24 jam yang lalu.');
    if (r.summary.error > 0 && b.allowErrors !== true) {
      throw httpError(409, `Masih ada ${r.summary.error} galat pada sandi.`, { code: 'ADA_GALAT' });
    }
    const buletin = `${r.bulletin.ttaaii} ${P.icao} ${r.bulletin.time}${bbb ? ` ${bbb}` : ''}\n${r.normalized}`;
    res.json(await sendBulletin(req, {
      action: 'metar.gts_send', produk: 'metar', jenis: `${P.jenis}${P.cor ? ' COR' : ''}`,
      icao: P.icao, buletin, detail: { galat: r.summary.error }, force: b.force === true,
    }));
  } catch (err) {
    if (!respondGtsError(res, err)) handleRouteError(res, err, 'Gagal mengirim METAR ke GTS');
  }
});

module.exports = router;
