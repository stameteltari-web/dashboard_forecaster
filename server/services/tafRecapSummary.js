/**
 * Ringkasan tab "Rekapitulasi & Analitik" Verifikasi TAF.
 * Alur: AI (Gemini) dulu; bila gagal/tidak tersedia → ringkasan sistem (aturan tetap, tanpa AI).
 * Data yang dikirim adalah 5 tabel rekap yang tampil di layar (dikirim client saat tombol ditekan),
 * disaring ke field yang dikenal dan dibatasi jumlah barisnya.
 */
const axios = require('axios');

const LIMITS = { forecasterSummary: 40, wxSkillSummary: 40, changeGroupSummary: 10, blindspotSummary: 8, criticalLogs: 40 };

const FIELDS = {
  forecasterSummary: ['forecaster', 'tafCount', 'akurasiTaf', 'totalErrors', 'mostErrorParam', 'arah', 'kec', 'vis', 'wx', 'jmlAwan', 'tinggiAwan'],
  wxSkillSummary: ['forecaster', 'tafCount', 'obsCount', 'hit', 'miss', 'falseAlarm', 'correctNegative', 'pod', 'far', 'gustMiss', 'note'],
  changeGroupSummary: ['group', 'obsCount', 'avgAccuracy', 'arah', 'kec', 'vis', 'wx', 'jmlAwan', 'tinggiAwan', 'totalSalah', 'worstParam'],
  blindspotSummary: ['rangeLabel', 'obsCount', 'avgAccuracy', 'arah', 'kec', 'vis', 'wx', 'jmlAwan', 'tinggiAwan', 'weakestParam', 'status'],
  criticalLogs: ['tafKey', 'tanggal', 'waktu', 'forecaster', 'severity', 'kategori', 'tafVal', 'metarVal'],
};

const PARAM_LABELS = { arah: 'arah angin', kec: 'kecepatan angin', vis: 'visibilitas', wx: 'cuaca signifikan (presipitasi)', jmlAwan: 'jumlah awan', tinggiAwan: 'tinggi dasar awan' };
const UNASSIGNED = 'Belum Di-assign';

function cleanValue(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean') return v;
  return String(v).replace(/[\u0000-\u001f]/g, ' ').slice(0, 160);
}

function sanitizeRecap(input) {
  const out = {};
  for (const [table, fields] of Object.entries(FIELDS)) {
    const rows = Array.isArray(input?.[table]) ? input[table].slice(0, LIMITS[table]) : [];
    out[table] = rows
      .filter((r) => r && typeof r === 'object')
      .map((r) => Object.fromEntries(fields.map((f) => [f, cleanValue(r[f])])));
  }
  return out;
}

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const fmt = (v) => `${Number(v).toFixed(1).replace('.', ',')}%`;

/** Ringkasan berbasis aturan (dipakai bila AI gagal). */
function buildSystemSummary(recap, periodLabel) {
  const fs = recap.forecasterSummary;
  if (!fs.length) return `Belum ada data rekapitulasi untuk ${periodLabel}.`;
  const lines = [];

  const totalTaf = fs.reduce((a, r) => a + (num(r.tafCount) || 0), 0);
  const weighted = fs.reduce((a, r) => a + (num(r.akurasiTaf) || 0) * (num(r.tafCount) || 0), 0);
  const avgAll = totalTaf ? weighted / totalTaf : 0;
  lines.push('RINGKASAN UMUM');
  lines.push(`- ${totalTaf} TAF terverifikasi pada ${periodLabel} dengan akurasi rata-rata ${fmt(avgAll)}.`);

  // Parameter terlemah (rata-rata tertimbang jumlah TAF)
  const paramAvg = {};
  for (const p of Object.keys(PARAM_LABELS)) {
    let s = 0; let n = 0;
    fs.forEach((r) => { if (num(r[p]) !== null) { s += r[p] * (num(r.tafCount) || 0); n += num(r.tafCount) || 0; } });
    if (n) paramAvg[p] = s / n;
  }
  const sortedParams = Object.entries(paramAvg).sort((a, b) => a[1] - b[1]);
  if (sortedParams.length) {
    const [wp, wv] = sortedParams[0];
    const [bp, bv] = sortedParams[sortedParams.length - 1];
    lines.push(`- Parameter terlemah: ${PARAM_LABELS[wp]} (${fmt(wv)}); terbaik: ${PARAM_LABELS[bp]} (${fmt(bv)}).`);
  }

  const assigned = fs.filter((r) => r.forecaster !== UNASSIGNED && num(r.tafCount));
  const unassigned = fs.find((r) => r.forecaster === UNASSIGNED);
  lines.push('', 'KINERJA FORECASTER');
  if (assigned.length) {
    const byAcc = assigned.slice().sort((a, b) => b.akurasiTaf - a.akurasiTaf);
    const top = byAcc[0];
    const low = byAcc[byAcc.length - 1];
    lines.push(`- Akurasi tertinggi: ${top.forecaster} (${fmt(top.akurasiTaf)}, ${top.tafCount} TAF).`);
    if (byAcc.length > 1) {
      lines.push(`- Akurasi terendah: ${low.forecaster} (${fmt(low.akurasiTaf)}, ${low.tafCount} TAF)${low.mostErrorParam && low.mostErrorParam !== '-' ? `; kesalahan terbanyak ${low.mostErrorParam}` : ''}.`);
    }
  } else {
    lines.push('- Belum ada TAF yang di-assign ke forecaster.');
  }
  if (unassigned) lines.push(`- ${unassigned.tafCount} TAF belum di-assign (akurasi ${fmt(unassigned.akurasiTaf)}). Assign forecaster agar rekap per orang lengkap.`);

  const wx = recap.wxSkillSummary;
  if (wx.length) {
    const sum = (k) => wx.reduce((a, r) => a + (num(r[k]) || 0), 0);
    const hit = sum('hit'); const miss = sum('miss'); const fa = sum('falseAlarm'); const gust = sum('gustMiss');
    const pod = hit + miss ? (hit / (hit + miss)) * 100 : 100;
    const far = hit + fa ? (fa / (hit + fa)) * 100 : 0;
    lines.push('', 'CUACA SIGNIFIKAN & GUST');
    lines.push(`- POD ${fmt(pod)}, FAR ${fmt(far)} (hit ${hit}, miss ${miss}, false alarm ${fa}).`);
    if (miss > 0) lines.push(`- ${miss} kejadian hujan sedang/lebat tidak terprakirakan.`);
    if (gust > 0) lines.push(`- ${gust} kejadian gust tidak terprakirakan.`);
  }

  const cg = recap.changeGroupSummary.filter((r) => num(r.obsCount));
  if (cg.length) {
    const worst = cg.slice().sort((a, b) => a.avgAccuracy - b.avgAccuracy)[0];
    lines.push('', 'CHANGE GROUP & WAKTU');
    lines.push(`- Kelompok perubahan terlemah: ${worst.group} (${fmt(worst.avgAccuracy)}, paling sering salah ${worst.worstParam || '-'}).`);
  }
  const blind = recap.blindspotSummary.filter((r) => String(r.status || '').includes('TITIK BUTA'));
  if (recap.blindspotSummary.length) {
    if (!cg.length) lines.push('', 'CHANGE GROUP & WAKTU');
    lines.push(blind.length
      ? `- Titik buta waktu: ${blind.map((r) => `${r.rangeLabel} (${fmt(r.avgAccuracy)}, terlemah ${r.weakestParam})`).join('; ')}.`
      : '- Tidak ada rentang waktu berstatus titik buta.');
  }

  const crit = recap.criticalLogs;
  lines.push('', 'KESALAHAN KRITIS');
  if (crit.length) {
    const kritis = crit.filter((c) => c.severity === 'KRITIS').length;
    const cat = {};
    crit.forEach((c) => { cat[c.kategori] = (cat[c.kategori] || 0) + 1; });
    const topCat = Object.entries(cat).sort((a, b) => b[1] - a[1])[0];
    lines.push(`- ${crit.length} temuan (${kritis} KRITIS). Paling sering: ${topCat[0]} (${topCat[1]}x).`);
  } else {
    lines.push('- Tidak ada temuan kesalahan kritis operasional.');
  }

  lines.push('', 'REKOMENDASI');
  if (sortedParams.length) lines.push(`- Fokuskan evaluasi pada prakiraan ${PARAM_LABELS[sortedParams[0][0]]}.`);
  if (blind.length) lines.push(`- Perhatikan pembaruan TAF (AMD/TEMPO) pada rentang ${blind.map((r) => r.rangeLabel).join(', ')}.`);
  if (crit.length) lines.push('- Tinjau ulang temuan kritis pada Tabel 5 bersama forecaster terkait.');
  return lines.join('\n');
}

async function generateAiSummary(recap, periodLabel, { timeoutMs = 30000 } = {}) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY belum diatur');
  const prompt = [
    'Anda adalah analis verifikasi prakiraan penerbangan (TAF) di Stasiun Meteorologi Kelas I El Tari Kupang (BMKG, bandara WATT).',
    `Buat ringkasan evaluasi untuk periode ${periodLabel} berdasarkan 5 tabel rekapitulasi verifikasi TAF vs METAR/SPECI (SOP/024/DM/X/2025) di bawah.`,
    'Aturan:',
    '1. Gunakan HANYA angka dan nama dari DATA. Jangan mengarang angka, nama, atau kejadian.',
    '2. Bahasa Indonesia baku, ringkas, untuk Ketua Tim Prakirawan. Teks biasa tanpa markdown (tanpa **, tanpa #).',
    '3. Susun dengan judul bagian huruf kapital lalu poin berawalan "- ": RINGKASAN UMUM, KINERJA FORECASTER, CUACA SIGNIFIKAN & GUST, CHANGE GROUP & WAKTU, KESALAHAN KRITIS, REKOMENDASI.',
    `4. "${UNASSIGNED}" berarti TAF belum dihubungkan ke forecaster; sebutkan bila ada, jangan dianggap orang.`,
    '5. Maksimal 2000 karakter. Rekomendasi harus konkret dan berdasar data.',
    '6. Jangan menyebut nama field/tabel teknis dari JSON (mis. wxSkillSummary, worstParam, jmlAwan, tafKey). Pakai istilah biasa: jumlah awan, tinggi dasar awan, arah angin, kecepatan angin, visibilitas, cuaca signifikan, POD, FAR. Tulis persen dengan koma desimal (mis. 90,4%).',
    '',
    'DATA:',
    JSON.stringify(recap),
  ].join('\n');

  const res = await axios.post(
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
    { contents: [{ parts: [{ text: prompt }] }] },
    { headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, timeout: timeoutMs }
  );
  const text = res.data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
  if (!text || text.length < 80) throw new Error('Respons AI kosong');
  return text.replace(/\*\*/g, '').replace(/^#+\s*/gm, '').slice(0, 4000);
}

/** Hasil: { summary, source: 'ai' | 'system', aiError? } */
async function buildRecapSummary(rawRecap, periodLabel) {
  const recap = sanitizeRecap(rawRecap);
  const label = String(periodLabel || 'periode terpilih').slice(0, 80);
  if (!recap.forecasterSummary.length) {
    return { summary: buildSystemSummary(recap, label), source: 'system', aiError: 'Tidak ada data rekap' };
  }
  try {
    return { summary: await generateAiSummary(recap, label), source: 'ai' };
  } catch (err) {
    const msg = err.response?.data?.error?.message || err.message || 'AI gagal';
    return { summary: buildSystemSummary(recap, label), source: 'system', aiError: String(msg).slice(0, 200) };
  }
}

module.exports = { buildRecapSummary, buildSystemSummary, sanitizeRecap };
