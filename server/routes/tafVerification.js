const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const puppeteer = require('puppeteer');
const {
  VERIFIKATOR_DEFAULT,
  runVerificationBatch,
  buildRecapitulation,
  formatTanggalUtc,
} = require('../services/tafVerificationEngine');
const { buildRecapSummary } = require('../services/tafRecapSummary');
const { buildQualityRecap } = require('../services/tafQuality');
const { metarRelation } = require('../services/metarVersions');
const auditLog = require('../utils/auditLog');

const KOP_SURAT = {
  instansi: 'BADAN METEOROLOGI, KLIMATOLOGI, DAN GEOFISIKA',
  stasiun: 'STASIUN METEOROLOGI KELAS I EL TARI KUPANG',
  alamat: 'Jl. Adi Sucipto Bandar Udara El Tari Kupang',
  kontak: 'Telp : (0380) 881613; 881607, Fax: (0380) 881613, Email : met_kupang@yahoo.com; stamet.eltari@bmkg.go.id',
  website: 'Website: meteoeltari.com',
  kota: 'Kupang',
  jabatanKiri: 'Kepala Stasiun Meteorologi Kelas I El Tari Kupang',
  namaKiri: "Sti Nenot'ek, S.Si., M.Si.",
  nipKiri: 'NIP. 19860623 200801 1 001',
  jabatanKanan: 'Ketua Tim Prakirawan',
  namaKanan: 'Ni Putu Nonik Prianti, S.ST., M.Si',
  nipKanan: 'NIP. 19890211 200911 2 001',
};

function mapDbRowToEvaluated(row) {
  return {
    tafId: row.taf_id,
    tafKey: row.taf_key,
    tglStr: formatTanggalUtc(row.tanggal_utc),
    jamStr: row.jam_utc,
    sandiTaf: row.sandi_taf,
    forecaster: row.forecaster_name || 'Belum Di-assign',
    verifikator: row.verifikator_name || VERIFIKATOR_DEFAULT,
    statusLabel: row.status_label,
    isComplete: row.is_complete,
    obsCount: row.obs_count,
    pct: {
      arah: Number(row.pct_arah),
      kec: Number(row.pct_kec),
      vis: Number(row.pct_vis),
      precip: Number(row.pct_precip),
      jmlAwan: Number(row.pct_jml_awan),
      tinggiAwan: row.pct_tinggi_awan !== null ? Number(row.pct_tinggi_awan) : null,
    },
    rataTotal: Number(row.rata_total),
    totalErrors: row.total_errors,
    errors: row.errors_json || {},
    wxStats: row.wx_stats_json || {},
    gustMiss: row.gust_miss || 0,
    criticalEvents: row.critical_events_json || [],
    detailRows: row.detail_rows_json || [],
    rawStates: row.raw_states_json || [],
    verifiedAt: row.verified_at,
  };
}

// POST /api/taf-verification/run - Jalankan verifikasi & simpan hasil ke DB
router.post('/run', requireAuth, async (req, res) => {
  try {
    const { date, month, resetAll } = req.body || {};
    const verifikatorName = req.user?.display_name || req.user?.username || VERIFIKATOR_DEFAULT;

    const tafConditions = [];
    const tafParams = [];
    if (date) {
      tafParams.push(date);
      tafConditions.push(`tanggal_utc = $${tafParams.length}`);
    } else if (month) {
      tafParams.push(`${month}%`);
      tafConditions.push(`TO_CHAR(tanggal_utc, 'YYYY-MM') LIKE $${tafParams.length}`);
    }

    const tafWhere = tafConditions.length > 0 ? `WHERE ${tafConditions.join(' AND ')}` : '';
    const [tafRes, metarRes] = await Promise.all([
      pool.query(`SELECT t.*, TO_CHAR(t.tanggal_utc, 'YYYY-MM-DD') AS tanggal_utc FROM database_taf t ${tafWhere} ORDER BY t.tanggal_utc ASC, t.jam_utc ASC`, tafParams),
      pool.query(`SELECT m.*, TO_CHAR(m.tanggal_utc, 'YYYY-MM-DD') AS tanggal_utc FROM ${await metarRelation()} m ORDER BY m.observed_at ASC NULLS LAST`),
    ]);

    if (resetAll && !date && !month) {
      await pool.query('DELETE FROM taf_verification_results');
    }

    const { evaluated, skipLogs } = runVerificationBatch(tafRes.rows, metarRes.rows, verifikatorName);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const ev of evaluated) {
        await client.query(
          `INSERT INTO taf_verification_results (
             taf_id, taf_key, tanggal_utc, jam_utc, forecaster_name, verifikator_name,
             status_label, is_complete, obs_count,
             pct_arah, pct_kec, pct_vis, pct_precip, pct_jml_awan, pct_tinggi_awan,
             rata_total, total_errors, errors_json, wx_stats_json, gust_miss,
             critical_events_json, detail_rows_json, raw_states_json, verified_at, updated_at
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9,
             $10, $11, $12, $13, $14, $15,
             $16, $17, $18, $19, $20,
             $21, $22, $23, NOW(), NOW()
           )
           ON CONFLICT (taf_id) DO UPDATE SET
             taf_key = EXCLUDED.taf_key,
             tanggal_utc = EXCLUDED.tanggal_utc,
             jam_utc = EXCLUDED.jam_utc,
             forecaster_name = EXCLUDED.forecaster_name,
             verifikator_name = EXCLUDED.verifikator_name,
             status_label = EXCLUDED.status_label,
             is_complete = EXCLUDED.is_complete,
             obs_count = EXCLUDED.obs_count,
             pct_arah = EXCLUDED.pct_arah,
             pct_kec = EXCLUDED.pct_kec,
             pct_vis = EXCLUDED.pct_vis,
             pct_precip = EXCLUDED.pct_precip,
             pct_jml_awan = EXCLUDED.pct_jml_awan,
             pct_tinggi_awan = EXCLUDED.pct_tinggi_awan,
             rata_total = EXCLUDED.rata_total,
             total_errors = EXCLUDED.total_errors,
             errors_json = EXCLUDED.errors_json,
             wx_stats_json = EXCLUDED.wx_stats_json,
             gust_miss = EXCLUDED.gust_miss,
             critical_events_json = EXCLUDED.critical_events_json,
             detail_rows_json = EXCLUDED.detail_rows_json,
             raw_states_json = EXCLUDED.raw_states_json,
             verified_at = NOW(),
             updated_at = NOW()`,
          [
            ev.tafId,
            ev.tafKey,
            ev.tglStr,
            ev.jamStr,
            ev.forecaster,
            ev.verifikator,
            ev.statusLabel,
            ev.isComplete,
            ev.obsCount,
            ev.pct.arah,
            ev.pct.kec,
            ev.pct.vis,
            ev.pct.precip,
            ev.pct.jmlAwan,
            ev.pct.tinggiAwan,
            ev.rataTotal,
            ev.totalErrors,
            JSON.stringify(ev.errors),
            JSON.stringify(ev.wxStats),
            ev.gustMiss,
            JSON.stringify(ev.criticalEvents),
            JSON.stringify(ev.detailRows),
            JSON.stringify(ev.rawStates),
          ]
        );
      }
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }

    res.json({
      status: 'OK',
      verifiedCount: evaluated.length,
      skipLogs,
    });
  } catch (err) {
    console.error('POST /api/taf-verification/run error:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/taf-verification/results - Ambil hasil verifikasi & rekapitulasi 5 tabel
router.get('/results', requireAuth, async (req, res) => {
  try {
    const { date, month, forecaster } = req.query;
    const conditions = [];
    const params = [];

    if (date) {
      params.push(date);
      conditions.push(`v.tanggal_utc = $${params.length}`);
    } else if (month) {
      params.push(`${month}%`);
      conditions.push(`TO_CHAR(v.tanggal_utc, 'YYYY-MM') LIKE $${params.length}`);
    }

    if (forecaster) {
      params.push(forecaster);
      conditions.push(`LOWER(TRIM(v.forecaster_name)) = LOWER(TRIM($${params.length}))`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await pool.query(
      `SELECT v.*, TO_CHAR(v.tanggal_utc, 'YYYY-MM-DD') AS tanggal_utc, t.sandi_taf
       FROM taf_verification_results v
       JOIN database_taf t ON t.id = v.taf_id
       ${whereClause}
       ORDER BY v.tanggal_utc DESC, v.jam_utc DESC`,
      params
    );

    const evaluated = rows.map(mapDbRowToEvaluated);
    const recapitulation = buildRecapitulation(evaluated);

    const datesRes = await pool.query(
      `SELECT DISTINCT TO_CHAR(tanggal_utc, 'YYYY-MM-DD') AS tgl FROM database_taf ORDER BY tgl DESC LIMIT 60`
    );

    res.json({
      evaluated,
      recapitulation,
      availableDates: datesRes.rows.map((r) => r.tgl),
    });
  } catch (err) {
    console.error('GET /api/taf-verification/results error:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/taf-verification/performance - Data performa untuk menu Performa & Dashboard Card
router.get('/performance', async (req, res) => {
  try {
    const { month, year, forecaster } = req.query;
    const targetYear = year || new Date().toISOString().slice(0, 4);

    const { rows } = await pool.query(
      `SELECT v.*, TO_CHAR(v.tanggal_utc, 'YYYY-MM-DD') AS tanggal_utc, t.sandi_taf
       FROM taf_verification_results v
       JOIN database_taf t ON t.id = v.taf_id
       WHERE EXTRACT(YEAR FROM v.tanggal_utc) = $1
       ORDER BY v.tanggal_utc DESC, v.jam_utc DESC`,
      [parseInt(targetYear, 10)]
    );

    const allYearEvaluated = rows.map(mapDbRowToEvaluated);
    const filteredForMonth = month
      ? allYearEvaluated.filter((e) => e.tglStr.startsWith(month))
      : allYearEvaluated;

    const { forecasterSummary, wxSkillSummary } = buildRecapitulation(filteredForMonth);

    // Kualitas sandi dari TAF Validator: semua TAF tahun itu, termasuk yang belum diverifikasi terhadap METAR.
    const { rows: tafRows } = await pool.query(
      `SELECT TO_CHAR(tanggal_utc, 'YYYY-MM-DD') AS tanggal, jam_utc, sandi_taf, forecaster_name
       FROM database_taf WHERE EXTRACT(YEAR FROM tanggal_utc) = $1`,
      [parseInt(targetYear, 10)]
    );
    const quality = buildQualityRecap(tafRows, { year: targetYear, month, forecaster });

    // Monthly trend JAN..DES (Tabel VI SOP)
    const monthlyTrend = Array.from({ length: 12 }, (_, idx) => {
      const mm = String(idx + 1).padStart(2, '0');
      const monthRows = allYearEvaluated.filter((e) => {
        const matchMonth = e.tglStr.startsWith(`${targetYear}-${mm}`);
        if (!matchMonth) return false;
        if (forecaster) {
          return e.forecaster.toLowerCase().trim() === forecaster.toLowerCase().trim();
        }
        return true;
      });
      if (monthRows.length === 0) {
        return { month: mm, count: 0, rataTotal: null, arah: null, kec: null, vis: null, wx: null, jmlAwan: null, tinggiAwan: null };
      }
      const avg = (arr) => Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2));
      const tgiVals = monthRows.map((r) => r.pct.tinggiAwan).filter((v) => v !== null);
      return {
        month: mm,
        count: monthRows.length,
        rataTotal: avg(monthRows.map((r) => r.rataTotal)),
        arah: avg(monthRows.map((r) => r.pct.arah)),
        kec: avg(monthRows.map((r) => r.pct.kec)),
        vis: avg(monthRows.map((r) => r.pct.vis)),
        wx: avg(monthRows.map((r) => r.pct.precip)),
        jmlAwan: avg(monthRows.map((r) => r.pct.jmlAwan)),
        tinggiAwan: tgiVals.length > 0 ? avg(tgiVals) : null,
      };
    });

    const personalTafs = forecaster
      ? filteredForMonth.filter((e) => e.forecaster.toLowerCase().trim() === forecaster.toLowerCase().trim())
      : [];

    res.json({
      year: targetYear,
      month: month || null,
      forecasterSummary,
      wxSkillSummary,
      monthlyTrend: monthlyTrend.map((m, i) => ({ ...m, kualitas: quality.trend[i] })),
      qualitySummary: quality.summary,
      personalTafs,
    });
  } catch (err) {
    console.error('GET /api/taf-verification/performance error:', err);
    res.status(500).json({ error: err.message });
  }
});

/** Verifikasi live satu tanggal (sama dengan isi laporan PDF). */
async function evaluateReportDay(dateStr, verifikatorName) {
  const [tafRes, metarRes] = await Promise.all([
    pool.query(`SELECT t.*, TO_CHAR(t.tanggal_utc, 'YYYY-MM-DD') AS tanggal_utc FROM database_taf t WHERE t.tanggal_utc = $1 ORDER BY t.jam_utc ASC`, [dateStr]),
    pool.query(`SELECT m.*, TO_CHAR(m.tanggal_utc, 'YYYY-MM-DD') AS tanggal_utc FROM ${await metarRelation()} m ORDER BY m.observed_at ASC NULLS LAST`),
  ]);
  return runVerificationBatch(tafRes.rows, metarRes.rows, verifikatorName);
}

function parseReportDate(value) {
  const dateStr = formatTanggalUtc(value);
  return dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : null;
}

// GET /api/taf-verification/report-check?date=YYYY-MM-DD - Cek sebelum cetak: TAF yang masih berjalan (< 12 jam)
router.get('/report-check', requireAuth, async (req, res) => {
  try {
    const dateStr = parseReportDate(req.query.date);
    if (!dateStr) return res.status(400).json({ error: 'Parameter ?date=YYYY-MM-DD wajib diisi.' });
    const { evaluated, skipLogs } = await evaluateReportDay(dateStr, VERIFIKATOR_DEFAULT);
    res.json({
      date: dateStr,
      total: evaluated.length,
      running: evaluated
        .filter((e) => !e.isComplete)
        .map((e) => ({ tafKey: e.tafKey, jam: e.jamStr, forecaster: e.forecaster, statusLabel: e.statusLabel, obsCount: e.obsCount })),
      skipLogs,
    });
  } catch (err) {
    console.error('GET /api/taf-verification/report-check error:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/taf-verification/ai-summary - Ringkasan tab Rekapitulasi (AI → cadangan ringkasan sistem)
// Body: { recap: { forecasterSummary, wxSkillSummary, changeGroupSummary, blindspotSummary, criticalLogs }, period }
router.post('/ai-summary', requireAuth, async (req, res) => {
  try {
    const { recap, period } = req.body || {};
    if (!recap || typeof recap !== 'object') return res.status(400).json({ error: 'Data rekapitulasi wajib dikirim.' });
    const result = await buildRecapSummary(recap, period);
    await auditLog(req, 'taf.recap_summary', { period: period || null, source: result.source, aiError: result.aiError || null });
    res.json({ status: 'OK', ...result });
  } catch (err) {
    console.error('POST /api/taf-verification/ai-summary error:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/taf-verification/report-pdf?date=YYYY-MM-DD - Cetak Laporan Harian Resmi BMKG (PDF)
router.get('/report-pdf', requireAuth, async (req, res) => {
  try {
    const dateStr = parseReportDate(req.query.date);
    if (!dateStr) {
      return res.status(400).json({ error: 'Parameter ?date=YYYY-MM-DD wajib diisi.' });
    }

    const verifikatorName = req.user?.display_name || req.user?.username || VERIFIKATOR_DEFAULT;
    const { evaluated: dayTafs, skipLogs } = await evaluateReportDay(dateStr, verifikatorName);

    if (dayTafs.length === 0) {
      return res.status(404).json({
        error: `Tidak ada data TAF & METAR yang valid untuk tanggal ${dateStr}. ${skipLogs.join(' ')}`,
      });
    }

    const { forecasterSummary } = buildRecapitulation(dayTafs);
    const html = buildOfficialReportHtml(dateStr, dayTafs, forecasterSummary);

    const browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
    try {
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'networkidle0' });
      // Puppeteer >= 22 mengembalikan Uint8Array; res.send() akan mengirimnya sebagai JSON (PDF rusak) bila tidak dijadikan Buffer.
      const pdfBuffer = Buffer.from(await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: { top: '12mm', right: '10mm', bottom: '12mm', left: '10mm' },
      }));

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="Laporan_Verifikasi_TAFOR_${dateStr}.pdf"`);
      res.send(pdfBuffer);
    } finally {
      await browser.close();
    }
  } catch (err) {
    console.error('GET /api/taf-verification/report-pdf error:', err);
    res.status(500).json({ error: err.message });
  }
});

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatTanggalIndo(tglYmd, upper = true) {
  const bulan = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];
  const parts = tglYmd.split('-');
  if (parts.length !== 3) return tglYmd;
  const label = `${parseInt(parts[2], 10)} ${bulan[parseInt(parts[1], 10) - 1] || parts[1]} ${parts[0]}`;
  return upper ? label.toUpperCase() : label;
}

function buildOfficialReportHtml(dateStr, dayTafs, forecasterSummary) {
  const tglJudul = formatTanggalIndo(dateStr, true);
  const tglTtd = formatTanggalIndo(new Date().toISOString().slice(0, 10), false);

  const rekRowsHtml = forecasterSummary
    .map(
      (f) => `
      <tr>
        <td style="text-align:left;font-weight:700;">${escHtml(f.forecaster)}</td>
        <td>${f.tafCount}</td>
        <td style="font-weight:700;">${f.akurasiTaf.toFixed(1)}%</td>
        <td>${f.totalErrors === 0 ? 'Tidak ada' : f.totalErrors}</td>
        <td>${escHtml(f.mostErrorParam)}</td>
        <td>${f.arah.toFixed(1)}%</td>
        <td>${f.kec.toFixed(1)}%</td>
        <td>${f.vis.toFixed(1)}%</td>
        <td>${f.wx.toFixed(1)}%</td>
        <td>${f.jmlAwan.toFixed(1)}%</td>
        <td>${f.tinggiAwan !== null ? `${f.tinggiAwan.toFixed(1)}%` : '-'}</td>
      </tr>`
    )
    .join('');

  const detailBlocksHtml = dayTafs
    .map((t) => {
      const endJam = String((parseInt(t.jamStr, 10) + 12) % 24).padStart(2, '0');
      const rowsHtml = t.detailRows
        .map((r) => {
          const cell = (val, isVer) => {
            if (!isVer) return `<td>${escHtml(val)}</td>`;
            const bg = val === 'B' ? '#dcfce7' : val === 'S' ? '#fee2e2' : '#f1f5f9';
            const fg = val === 'B' ? '#166534' : val === 'S' ? '#991b1b' : '#64748b';
            return `<td style="background:${bg};color:${fg};font-weight:700;">${escHtml(val)}</td>`;
          };
          return `
            <tr>
              <td>${escHtml(r[0])}</td>
              <td>${escHtml(r[1])}</td>
              <td style="text-align:left;font-family:Consolas,monospace;font-size:7.5px;">${escHtml(r[2])}</td>
              ${cell(r[3], false)}${cell(r[4], false)}${cell(r[5], true)}
              ${cell(r[6], false)}${cell(r[7], false)}${cell(r[8], true)}
              ${cell(r[9], false)}${cell(r[10], false)}${cell(r[11], true)}
              ${cell(r[12], false)}${cell(r[13], false)}${cell(r[14], true)}
              ${cell(r[15], false)}${cell(r[16], false)}${cell(r[17], true)}
              ${cell(r[18], false)}${cell(r[19], false)}${cell(r[20], true)}
            </tr>`;
        })
        .join('');

      return `
        <div class="taf-block">
          <div class="taf-block-head">
            <span class="badge-dark">TAF ${escHtml(t.jamStr)} UTC</span>
            <span><strong>Forecaster:</strong> ${escHtml(t.forecaster)} (${escHtml(t.jamStr)}:00 - ${endJam}:00 UTC)</span>
            <span><strong>Verifikator:</strong> ${escHtml(t.verifikator)}</span>
            <span class="badge-green">Akurasi: ${t.rataTotal.toFixed(1)}%</span>
          </div>
          <div class="sandi-box"><strong>SANDI TAF:</strong> ${escHtml(t.sandiTaf)}</div>
          <table class="obs-table">
            <thead>
              <tr>
                <th rowspan="2">Waktu</th>
                <th rowspan="2">Change Group</th>
                <th rowspan="2">Sandi METAR Aktual</th>
                <th colspan="3">Arah</th>
                <th colspan="3">Kec</th>
                <th colspan="3">Vis</th>
                <th colspan="3">Wx</th>
                <th colspan="3">Jml Awan</th>
                <th colspan="3">Tgi Awan</th>
              </tr>
              <tr>
                <th>T</th><th>M</th><th>V</th>
                <th>T</th><th>M</th><th>V</th>
                <th>T</th><th>M</th><th>V</th>
                <th>T</th><th>M</th><th>V</th>
                <th>T</th><th>M</th><th>V</th>
                <th>T</th><th>M</th><th>V</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
            <tfoot>
              <tr>
                <td colspan="3" style="text-align:right;font-weight:700;">PERSENTASE AKURASI (%) [${t.obsCount} Obs]</td>
                <td colspan="3">${t.pct.arah.toFixed(1)}%</td>
                <td colspan="3">${t.pct.kec.toFixed(1)}%</td>
                <td colspan="3">${t.pct.vis.toFixed(1)}%</td>
                <td colspan="3">${t.pct.precip.toFixed(1)}%</td>
                <td colspan="3">${t.pct.jmlAwan.toFixed(1)}%</td>
                <td colspan="3">${t.pct.tinggiAwan !== null ? `${t.pct.tinggiAwan.toFixed(1)}%` : '-'}</td>
              </tr>
            </tfoot>
          </table>
        </div>`;
    })
    .join('');

  return `<!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8" />
    <style>
      body { font-family: Arial, sans-serif; font-size: 9px; color: #0f172a; margin: 0; }
      .kop { text-align: center; border-bottom: 3px solid #000; padding-bottom: 6px; margin-bottom: 10px; }
      .kop h1 { font-size: 13px; margin: 0; }
      .kop h2 { font-size: 15px; margin: 2px 0; }
      .kop p { font-size: 8.5px; margin: 1px 0; color: #334155; }
      .title { text-align: center; background: #f1f5f9; padding: 6px; font-weight: 700; font-size: 11px; margin-bottom: 10px; border: 1px solid #cbd5e1; }
      h3 { font-size: 10px; margin: 10px 0 4px; }
      table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
      th, td { border: 1px solid #94a3b8; padding: 3px 4px; text-align: center; }
      th { background: #cbd5e1; font-weight: 700; }
      .taf-block { border: 1px solid #64748b; margin-bottom: 10px; page-break-inside: avoid; }
      .taf-block-head { display: flex; justify-content: space-between; align-items: center; background: #e2e8f0; padding: 4px 6px; font-size: 8.5px; }
      .badge-dark { background: #0f172a; color: #fff; padding: 2px 6px; font-weight: 700; border-radius: 3px; }
      .badge-green { background: #dcfce7; color: #166534; padding: 2px 6px; font-weight: 700; border-radius: 3px; }
      .sandi-box { padding: 4px 6px; background: #f8fafc; font-family: Consolas, monospace; font-size: 8px; border-bottom: 1px solid #cbd5e1; }
      .obs-table { margin-bottom: 0; font-size: 7.5px; }
      .obs-table tfoot td { background: #eff6ff; color: #1d4ed8; font-weight: 700; }
      .ttd-grid { display: flex; justify-content: space-between; margin-top: 18px; page-break-inside: avoid; }
      .ttd-col { width: 42%; text-align: center; font-size: 9.5px; }
      .ttd-space { height: 48px; }
    </style>
  </head>
  <body>
    <div class="kop">
      <h1>${escHtml(KOP_SURAT.instansi)}</h1>
      <h2>${escHtml(KOP_SURAT.stasiun)}</h2>
      <p>${escHtml(KOP_SURAT.alamat)} • ${escHtml(KOP_SURAT.website)}</p>
      <p>${escHtml(KOP_SURAT.kontak)}</p>
    </div>
    <div class="title">LAPORAN VERIFIKASI HARIAN AERODROME FORECAST (TAFOR) - ${escHtml(tglJudul)}</div>
    <h3>1. REKAPITULASI KINERJA PER FORECASTER (${escHtml(tglJudul)})</h3>
    <table>
      <thead>
        <tr>
          <th>Forecaster</th><th>Jml TAF</th><th>Akurasi TAF</th><th>Jml Salah</th>
          <th>Kesalahan Terbanyak</th><th>Arah</th><th>Kec</th><th>Vis</th><th>Wx</th><th>Jml Awan</th><th>Tgi Awan</th>
        </tr>
      </thead>
      <tbody>${rekRowsHtml}</tbody>
    </table>
    <h3>2. RINCIAN VERIFIKASI HARIAN (${escHtml(tglJudul)})</h3>
    ${detailBlocksHtml}
    <div class="ttd-grid">
      <div class="ttd-col">
        <div>Mengetahui,</div>
        <div>${escHtml(KOP_SURAT.jabatanKiri)}</div>
        <div class="ttd-space"></div>
        <div style="font-weight:700;">${escHtml(KOP_SURAT.namaKiri)}</div>
        <div>${escHtml(KOP_SURAT.nipKiri)}</div>
      </div>
      <div class="ttd-col">
        <div>${escHtml(KOP_SURAT.kota)}, ${escHtml(tglTtd)}</div>
        <div>${escHtml(KOP_SURAT.jabatanKanan)}</div>
        <div class="ttd-space"></div>
        <div style="font-weight:700;">${escHtml(KOP_SURAT.namaKanan)}</div>
        <div>${escHtml(KOP_SURAT.nipKanan)}</div>
      </div>
    </div>
  </body>
  </html>`;
}

module.exports = router;
