// TAF Validator — validasi sandi TAF sesuai SOP TAF BMKG 2025 sebelum dikirim ke GTS/BMKGsatu.
// Hanya baca: tidak menyimpan apa pun. Simpan ke Data TAF memakai POST /api/taf-db yang sudah ada.
const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const { handleRouteError } = require('../utils/security');
const { TAF_AERODROMES, validateTaf, applyContext } = require('../utils/tafValidator');

const MAX_LEN = 2000;
const HOUR = 3600000;

// GET /api/taf-validator/aerodromes — daftar bandara tanggung jawab (Lampiran 22 SOP)
router.get('/aerodromes', requireAuth, (req, res) => {
  res.json({ items: TAF_AERODROMES });
});

// POST /api/taf-validator/validate — { sandi, icao, jenis }
router.post('/validate', requireAuth, async (req, res) => {
  try {
    const sandi = typeof req.body?.sandi === 'string' ? req.body.sandi.slice(0, MAX_LEN) : '';
    const icao = typeof req.body?.icao === 'string' ? req.body.icao.trim().toUpperCase().slice(0, 4) : '';
    const jenis = ['TAF', 'AMD', 'COR'].includes(req.body?.jenis) ? req.body.jenis : undefined;

    // Acuan bulan (cek TAF terdahulu): tanggal YYYY-MM-DD dari header; tanpa ini bulan dipilih terdekat ke hari ini.
    const refDate = typeof req.body?.refDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.refDate) ? req.body.refDate : null;
    const refMs = refDate ? Date.parse(`${refDate}T12:00:00Z`) : NaN;
    const result = validateTaf(sandi, { nowMs: Date.now(), refMs: Number.isFinite(refMs) ? refMs : undefined, icao: icao || undefined, jenis });
    const P = result.parsed;

    // Konteks dari database hanya untuk WATT (Data TAF & Data METAR hanya berisi WATT).
    let metar = null;
    let slotTaf = null;
    let previousSlotTaf = null;
    let metarRefIso = null;
    if (P && P.icao === 'WATT' && !P.nil) {
      // METAR pembanding: terakhir yang diamati pada/sebelum waktu terbit TAF (mis. TAF 00Z terbit 2300Z → METAR ≤ 2300Z).
      const refMs = Math.min(P.issueMs ?? Date.now(), Date.now());
      metarRefIso = new Date(refMs).toISOString();
      const mRes = await pool.query(
        `SELECT sandi_metar, observed_at
           FROM database_metar
          WHERE station_icao = 'WATT' AND observed_at IS NOT NULL
            AND observed_at <= $1 AND observed_at >= $2
          ORDER BY observed_at DESC
          LIMIT 1`,
        [new Date(refMs), new Date(refMs - 3 * HOUR)]
      );
      if (mRes.rows[0]) metar = { sandi: mRes.rows[0].sandi_metar, observedAt: mRes.rows[0].observed_at };

      if (P.slot) {
        const key = `${P.slot.tanggal}_${P.slot.jam}`;
        const prevMs = Date.parse(`${P.slot.tanggal}T${P.slot.jam}:00:00Z`) - 6 * HOUR;
        const prevDate = new Date(prevMs);
        const prevKey = `${prevDate.toISOString().slice(0, 10)}_${String(prevDate.getUTCHours()).padStart(2, '0')}`;
        const tRes = await pool.query(
          `SELECT taf_key, sandi_taf, forecaster_name, source, updated_at
             FROM database_taf WHERE taf_key = ANY($1)`,
          [[key, prevKey]]
        );
        const byKey = Object.fromEntries(tRes.rows.map((r) => [r.taf_key, r]));
        const toCtx = (r) => (r ? { tafKey: r.taf_key, sandi: r.sandi_taf, forecaster: r.forecaster_name || null, source: r.source, updatedAt: r.updated_at } : null);
        slotTaf = toCtx(byKey[key]);
        previousSlotTaf = toCtx(byKey[prevKey]);
      }
    }

    applyContext(result, { metar, slotTaf });
    if (result.context) Object.assign(result.context, { previousSlotTaf, metarRefIso });

    res.json({
      issues: result.issues,
      passed: result.passed,
      summary: result.summary,
      tokens: result.tokens.map(({ i, text, start, end, role, level }) => ({ i, text, start, end, role: role || null, level: level || null })),
      parsed: P
        ? {
            jenis: P.jenis,
            icao: P.icao,
            nil: P.nil,
            cnl: P.cnl,
            issueIso: P.issueIso,
            startIso: P.startIso,
            endIso: P.endIso,
            slot: P.slot || null,
            header: P.header || null,
          }
        : null,
      groups: result.groups.map((g) => ({
        kind: g.kind,
        label: g.label,
        prob: g.prob || null,
        startIso: g.startMs != null ? new Date(g.startMs).toISOString() : null,
        endIso: g.endMs != null ? new Date(g.endMs).toISOString() : null,
        text: g.text,
        reasons: g.reasons || [],
      })),
      normalized: result.normalized,
      translation: result.translation,
      bulletin: result.bulletin,
      context: result.context || { metar: null, slotTaf: null, previousSlotTaf, metarRefIso },
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memvalidasi TAF');
  }
});

module.exports = router;
