// TAF Validator — validasi sandi TAF sesuai SOP TAF BMKG 2025 sebelum dikirim ke GTS/BMKGsatu.
// Validasi hanya baca; POST /send-gts mengirim buletin ke GTS lewat webhook n8n. Simpan ke Data TAF memakai POST /api/taf-db yang sudah ada.
const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const { metarRelation } = require('../services/metarVersions');
const { handleRouteError } = require('../utils/security');
const { TAF_AERODROMES, validateTaf, applyContext } = require('../utils/tafValidator');
const { syncMetarFromN8n } = require('../services/metarSyncService');
const { sendBulletin, respondGtsError, httpError } = require('../services/gtsService');

const MAX_LEN = 2000;
const HOUR = 3600000;
// Ambil METAR terbaru dari n8n paling sering sekali per 45 detik (semua pengguna), agar validasi otomatis tidak membanjiri n8n.
const METAR_SYNC_MIN_GAP = 45000;
let lastMetarSync = { at: 0, promise: null, result: null };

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
    let metarExpectedIso = null;
    let metarStale = false;
    if (P && P.icao === 'WATT' && !P.nil) {
      // METAR pembanding: terakhir yang diamati pada/sebelum waktu terbit TAF (mis. TAF 00Z terbit 2300Z → METAR ≤ 2300Z).
      const refMs = Math.min(P.issueMs ?? Date.now(), Date.now());
      metarRefIso = new Date(refMs).toISOString();
      const mRes = await pool.query(
        `SELECT sandi_metar, observed_at
           FROM ${await metarRelation({ withSpeci: true })} m
          WHERE station_icao = 'WATT' AND observed_at IS NOT NULL
            AND observed_at <= $1 AND observed_at >= $2
          ORDER BY observed_at DESC
          LIMIT 1`,
        [new Date(refMs), new Date(refMs - 3 * HOUR)]
      );
      if (mRes.rows[0]) metar = { sandi: mRes.rows[0].sandi_metar, observedAt: mRes.rows[0].observed_at };

      // METAR rutin jam penuh terakhir yang seharusnya sudah ada pada waktu terbit (dikirim GTS menit 00–03).
      // Bila belum ada di Data METAR (sync otomatis hanya tiap 6 jam), client menawarkan/menjalankan "Ambil METAR terbaru".
      // Hanya untuk TAF yang sedang dibuat (waktu acuan ≤ 3 jam lalu), bukan cek TAF terdahulu.
      const expectedMs = Math.floor(refMs / HOUR) * HOUR;
      metarExpectedIso = new Date(expectedMs).toISOString();
      const live = Date.now() - refMs <= 3 * HOUR;
      metarStale = live && (!metar || new Date(metar.observedAt).getTime() < expectedMs);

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
    if (result.context) Object.assign(result.context, { previousSlotTaf, metarRefIso, metarExpectedIso, metarStale });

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
      context: result.context || { metar: null, slotTaf: null, previousSlotTaf, metarRefIso, metarExpectedIso, metarStale },
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memvalidasi TAF');
  }
});

// POST /api/taf-validator/send-gts — { sandi, icao, jenis, bbb, allowErrors, force }
// Buletin dirangkai ulang di server dari hasil validasi, bukan dari teks buletin kiriman browser.
router.post('/send-gts', requireAuth, async (req, res) => {
  try {
    const b = req.body || {};
    const sandi = typeof b.sandi === 'string' ? b.sandi.slice(0, MAX_LEN) : '';
    const bbb = String(b.bbb || '').toUpperCase();
    if (bbb && !/^(AA|CC|RR)[A-X]$/.test(bbb)) throw httpError(400, 'Kelompok BBB tidak valid.');
    const icao = typeof b.icao === 'string' ? b.icao.trim().toUpperCase().slice(0, 4) : '';
    const jenis = ['TAF', 'AMD', 'COR'].includes(b.jenis) ? b.jenis : undefined;
    const r = applyContext(validateTaf(sandi, { nowMs: Date.now(), icao: icao || undefined, jenis }), { metar: null, slotTaf: null });
    if (!r?.bulletin || !r.parsed) throw httpError(400, 'Sandi TAF belum lengkap: heading buletin tidak bisa dibuat.');
    if (r.parsed.endIso && Date.parse(r.parsed.endIso) <= Date.now()) throw httpError(400, 'Masa berlaku TAF ini sudah lewat.');
    if (r.summary.error > 0 && b.allowErrors !== true) {
      throw httpError(409, `Masih ada ${r.summary.error} galat pada sandi.`, { code: 'ADA_GALAT' });
    }
    const { ttaaii, time } = r.bulletin;
    const buletin = `${ttaaii} ${r.parsed.icao} ${time}${bbb ? ` ${bbb}` : ''}\n${r.normalized}`;
    res.json(await sendBulletin(req, {
      action: 'taf.gts_send', produk: 'taf', jenis: r.parsed.jenis === 'TAF' ? 'TAF' : `TAF ${r.parsed.jenis}`,
      icao: r.parsed.icao, buletin, detail: { galat: r.summary.error }, force: b.force === true,
    }));
  } catch (err) {
    if (!respondGtsError(res, err)) handleRouteError(res, err, 'Gagal mengirim TAF ke GTS');
  }
});

// POST /api/taf-validator/sync-metar — ambil METAR terbaru dari n8n ke Data METAR (sama dengan "Get METAR" di Data METAR),
// dibatasi sekali per 45 detik; permintaan dalam jeda itu memakai hasil terakhir.
router.post('/sync-metar', requireAuth, async (req, res) => {
  try {
    const now = Date.now();
    let reused = false;
    if (lastMetarSync.promise) {
      reused = true;
    } else if (now - lastMetarSync.at < METAR_SYNC_MIN_GAP && lastMetarSync.result) {
      reused = true;
    } else {
      const actor = req.user?.display_name || req.user?.username || 'manual';
      lastMetarSync.at = now;
      lastMetarSync.promise = syncMetarFromN8n({ triggerType: 'MANUAL', triggeredBy: `TAF Validator · ${actor}`.slice(0, 100) })
        .then((r) => { lastMetarSync.result = { ...r, error: null }; return lastMetarSync.result; })
        .catch((err) => { lastMetarSync.result = { error: err.message || 'Gagal mengambil METAR' }; return lastMetarSync.result; })
        .finally(() => { lastMetarSync.promise = null; });
    }
    const result = lastMetarSync.promise ? await lastMetarSync.promise : lastMetarSync.result;

    const { rows } = await pool.query(
      `SELECT sandi_metar, observed_at FROM ${await metarRelation({ withSpeci: true })} m
        WHERE station_icao = 'WATT' AND observed_at IS NOT NULL
        ORDER BY observed_at DESC LIMIT 1`
    );
    const latest = rows[0] ? { sandi: rows[0].sandi_metar, observedAt: rows[0].observed_at } : null;
    if (result?.error) {
      return res.status(502).json({ status: 'error', error: `Gagal mengambil METAR dari n8n: ${result.error}`, latest, syncedAt: new Date(lastMetarSync.at).toISOString() });
    }
    res.json({
      status: 'ok',
      reused,
      insertedCount: result?.insertedCount ?? 0,
      updatedCount: result?.updatedCount ?? 0,
      syncedAt: new Date(lastMetarSync.at).toISOString(),
      latest,
    });
  } catch (err) {
    handleRouteError(res, err, 'Gagal mengambil METAR terbaru');
  }
});

module.exports = router;
