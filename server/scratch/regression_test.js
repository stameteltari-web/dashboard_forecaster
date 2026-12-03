/**
 * Manual Regression Tests via API — Fixed routes
 * Tests all checklist items from SECURITY_ROLLOUT.md Step 5
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const { Pool } = require('pg');

const BASE_URL = `http://127.0.0.1:${process.env.PORT || 8005}`;
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

let cookieJar = '';
let csrfToken = '';

function storeCookies(headers) {
  const setCookie = headers.getSetCookie ? headers.getSetCookie() : [];
  if (setCookie.length === 0) return;
  const next = new Map(
    cookieJar.split(';').map(p => p.trim()).filter(Boolean)
      .map(p => { const [k, ...v] = p.split('='); return [k, v.join('=')]; })
  );
  setCookie.forEach(cookie => {
    const [pair] = cookie.split(';');
    const [k, ...v] = pair.split('=');
    next.set(k, v.join('='));
  });
  cookieJar = Array.from(next.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
}

async function request(pathStr, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (cookieJar) headers.Cookie = cookieJar;
  if (csrfToken && !['GET', 'HEAD', 'OPTIONS'].includes((options.method || 'GET').toUpperCase())) {
    headers['X-CSRF-Token'] = csrfToken;
  }
  const res = await fetch(`${BASE_URL}${pathStr}`, { ...options, headers });
  storeCookies(res.headers);
  const text = await res.text();
  let body = {};
  try { body = text ? JSON.parse(text) : {}; } catch (_) { body = { raw: text.substring(0, 300) }; }
  return { res, body };
}

const results = [];
function record(name, pass, detail = '') {
  results.push({ name, pass, detail });
  console.log(`[${pass ? 'PASS' : 'FAIL'}] ${name}${detail ? ` — ${detail}` : ''}`);
}

async function run() {
  console.log('=== SECURITY ROLLOUT — Step 5: Manual Regression API Tests ===\n');

  // ─── 1. Login/Logout & /api/auth/me ───
  console.log('─── 1. Login/Logout & /api/auth/me ───');
  
  const login = await request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'superadmin', password: 'admin123' }),
  });
  csrfToken = login.body.csrfToken || '';
  record('Login succeeds', login.res.ok && Boolean(csrfToken), `status=${login.res.status}`);

  const me = await request('/api/auth/me');
  record('/api/auth/me returns authenticated', me.res.ok && me.body.authenticated === true, `user=${me.body.user?.username}`);

  // ─── 2. Save and recall harian ───
  console.log('\n─── 2. Save and recall harian ───');
  const today = new Date().toISOString().slice(0, 10);

  // Recall harian (GET /api/daily/recall?tglId=...)
  const harianRecall = await request(`/api/daily/recall?tglId=${today}`);
  record('Harian recall works', harianRecall.res.ok, `status=${harianRecall.res.status}, exists=${harianRecall.body.exists}`);

  // Save harian (POST /api/daily/save with proper fields)
  const harianSave = await request('/api/daily/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ID_Tanggal: today,
      Forecaster: 'Smoke Test',
      Dinamika_Atmosfer: 'Security smoke test entry',
      Himbauan: 'Test himbauan',
      Day1_Waspada: '-', Day1_Siaga: '-', Day1_Awas: '-', Day1_Angin: '-',
      Day2_Waspada: '-', Day2_Siaga: '-', Day2_Awas: '-', Day2_Angin: '-',
      Day3_Waspada: '-', Day3_Siaga: '-', Day3_Awas: '-', Day3_Angin: '-',
      StatusQC: 'NEED QC',
      StatusKirimSosmed: 'Belum Terkirim',
      RawCheckboxes: {},
      NIP: '000000',
    }),
  });
  record('Harian save works', harianSave.res.ok, `status=${harianSave.res.status}, msg=${harianSave.body.message}`);

  // Recall after save
  const harianRecall2 = await request(`/api/daily/recall?tglId=${today}`);
  record('Harian recall after save', harianRecall2.res.ok && harianRecall2.body.exists === true, `exists=${harianRecall2.body.exists}`);

  // ─── 3. Save and recall mingguan ───
  console.log('\n─── 3. Save and recall mingguan ───');

  const weeklyRecall = await request(`/api/weekly/recall?tglId=${today}`);
  record('Mingguan recall works', weeklyRecall.res.ok, `status=${weeklyRecall.res.status}, exists=${weeklyRecall.body.exists}`);

  // ─── 4. Save and recall bandara ───
  console.log('\n─── 4. Save and recall bandara ───');

  const bandaraSave = await request('/api/bandara/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tglId: today,
      forecaster: 'Smoke Test',
      peringatan: 'Test bandara',
      raw_json: { test: true },
      statusQC: 'NEED QC',
      statusSosmed: 'Belum Terkirim',
      nip: '000000',
    }),
  });
  record('Bandara save works', bandaraSave.res.ok, `status=${bandaraSave.res.status}, msg=${bandaraSave.body.message}`);

  const bandaraRecall = await request(`/api/bandara/recall?tglId=${today}`);
  record('Bandara recall works', bandaraRecall.res.ok && bandaraRecall.body.exists === true, `exists=${bandaraRecall.body.exists}`);

  // ─── 5. QC pass/update ───
  console.log('\n─── 5. QC pass/update ───');

  const qcApprove = await request('/api/qc/approve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tglId: today, type: 'harian' }),
  });
  record('QC approve works', qcApprove.res.ok, `status=${qcApprove.res.status}, msg=${qcApprove.body.message}`);

  const qcUpdate = await request('/api/qc/update', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tglId: today, type: 'bandara', status: 'QC PASS' }),
  });
  record('QC update works', qcUpdate.res.ok, `status=${qcUpdate.res.status}, msg=${qcUpdate.body.message}`);

  // ─── 6. PDF generate (will depend on GAS, just test the endpoint responds) ───
  console.log('\n─── 6. PDF generate ───');

  const pdfGenerate = await request('/api/pdf/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tglId: today }),
  });
  // Status can be success (if GAS works) or error (if GAS unavailable) — just not 500 crash
  record('PDF generate endpoint responds (no crash)', pdfGenerate.res.status < 500, 
    `status=${pdfGenerate.res.status}, result=${pdfGenerate.body.status}, msg=${pdfGenerate.body.message || pdfGenerate.body.url || ''}`);

  // ─── 7. Logout ───
  console.log('\n─── 7. Logout ───');

  const logout = await request('/api/auth/logout', { method: 'POST' });
  record('Logout works', logout.res.ok, `status=${logout.res.status}`);

  const afterLogout = await request('/api/auth/me');
  record('After logout /me returns 401', afterLogout.res.status === 401, `status=${afterLogout.res.status}`);

  // ─── 8. Audit log verification ───
  console.log('\n─── 8. Audit log verification ───');
  try {
    const auditCount = await pool.query('SELECT COUNT(*) as cnt FROM audit_logs');
    console.log(`  Total audit_logs rows: ${auditCount.rows[0].cnt}`);
    
    const auditResult = await pool.query(
      'SELECT action, username, ip_address, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 15'
    );
    if (auditResult.rows.length > 0) {
      console.log('  Recent audit log entries:');
      auditResult.rows.forEach(r =>
        console.log(`    [${r.created_at.toISOString().slice(0,19)}] ${r.action.padEnd(25)} by ${(r.username||'?').padEnd(12)} from ${r.ip_address}`)
      );
      record('Audit logs have entries', true, `${auditResult.rows.length} recent entries`);
    } else {
      record('Audit logs have entries', false, 'No audit log entries found');
    }

    // Check expected actions exist
    const actions = await pool.query('SELECT DISTINCT action FROM audit_logs ORDER BY action');
    const actionList = actions.rows.map(r => r.action);
    console.log(`\n  Distinct actions: ${actionList.join(', ')}`);
    
    const expectedActions = ['daily.save', 'qc.approve'];
    const missingActions = expectedActions.filter(a => !actionList.includes(a));
    record('Expected audit actions logged (save, QC)', missingActions.length === 0, 
      missingActions.length > 0 ? `missing: ${missingActions.join(', ')}` : `found: ${expectedActions.join(', ')}`);
  } catch (err) {
    record('Audit logs DB check', false, err.message);
  }

  // ═══ SUMMARY ═══
  console.log('\n═══════════════════════════════════════');
  console.log('         REGRESSION TEST SUMMARY       ');
  console.log('═══════════════════════════════════════');
  const passed = results.filter(r => r.pass).length;
  const failed = results.filter(r => !r.pass);
  console.log(`Total: ${results.length} | ✅ Passed: ${passed} | ❌ Failed: ${failed.length}`);
  if (failed.length > 0) {
    console.log('\nFailed tests:');
    failed.forEach(f => console.log(`  ❌ ${f.name}: ${f.detail}`));
  } else {
    console.log('\n🎉 All regression tests passed!');
  }

  await pool.end();
  if (failed.length > 0) process.exit(1);
}

run().catch(err => {
  console.error(err);
  pool.end();
  process.exit(1);
});
