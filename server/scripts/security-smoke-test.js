const BASE_URL = process.env.SMOKE_BASE_URL || `http://127.0.0.1:${process.env.PORT || 8005}`;
const ADMIN_USER = process.env.SMOKE_ADMIN_USER || process.env.INITIAL_ADMIN_USER;
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD || process.env.INITIAL_ADMIN_PASSWORD;

let cookieJar = '';
let csrfToken = '';
const results = [];

function record(name, pass, detail = '') {
  results.push({ name, pass, detail });
  const marker = pass ? 'PASS' : 'FAIL';
  console.log(`[${marker}] ${name}${detail ? ` - ${detail}` : ''}`);
}

function storeCookies(headers) {
  const setCookie = headers.getSetCookie ? headers.getSetCookie() : [];
  if (setCookie.length === 0) return;
  const next = new Map(
    cookieJar
      .split(';')
      .map(part => part.trim())
      .filter(Boolean)
      .map(part => {
        const [key, ...value] = part.split('=');
        return [key, value.join('=')];
      })
  );
  setCookie.forEach(cookie => {
    const [pair] = cookie.split(';');
    const [key, ...value] = pair.split('=');
    next.set(key, value.join('='));
  });
  cookieJar = Array.from(next.entries()).map(([key, value]) => `${key}=${value}`).join('; ');
}

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (cookieJar) headers.Cookie = cookieJar;
  if (csrfToken && !['GET', 'HEAD', 'OPTIONS'].includes((options.method || 'GET').toUpperCase())) {
    headers['X-CSRF-Token'] = csrfToken;
  }
  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  storeCookies(res.headers);
  const text = await res.text();
  let body = {};
  try { body = text ? JSON.parse(text) : {}; } catch (_err) { body = { raw: text }; }
  return { res, body };
}

async function expectStatus(name, path, options, expected) {
  try {
    const { res } = await request(path, options);
    record(name, res.status === expected, `expected ${expected}, got ${res.status}`);
  } catch (err) {
    record(name, false, err.message);
  }
}

async function run() {
  console.log(`Security smoke target: ${BASE_URL}`);

  await expectStatus('health is public', '/api/health', {}, 200);
  await expectStatus('daily save without login is rejected', '/api/daily/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  }, 401);
  await expectStatus('display settings write without login is rejected', '/api/display/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  }, 401);
  await expectStatus('metar document without login is rejected', '/api/metar-doc/pdf', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }, 401);
  await expectStatus('me45 without login is rejected', '/api/me45', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }, 401);
  await expectStatus('metar quality without login is rejected', '/api/metar-db/quality', {}, 401);
  await expectStatus('wxrev without login is rejected', '/api/wxrev', {}, 401);
  for (const path of ['/api/forecasters', '/api/dashboard-products/katim-forecaster', '/api/aerodrome/default-verifikator']) {
    await expectStatus(`NIP/TTD without login is rejected: ${path}`, path, {}, 401);
  }
  for (const path of ['/api/admin/summary', '/api/admin/audit-logs']) {
    await expectStatus(`admin panel data without login is rejected: ${path}`, path, {}, 401);
  }
  await expectStatus('asset proxy rejects non-https localhost', '/api/assets/proxy?url=http://localhost/private.png', {}, 400);
  await expectStatus('sosmed finalize without webhook secret is rejected', '/api/sosmed/finalize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tglId: '2026-05-22', type: 'harian' }),
  }, 401);

  if (ADMIN_USER && ADMIN_PASSWORD) {
    const login = await request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: ADMIN_USER, password: ADMIN_PASSWORD }),
    });
    csrfToken = login.body.csrfToken || '';
    record('login works with smoke credentials', login.res.ok && Boolean(csrfToken), `status ${login.res.status}`);

    const me = await request('/api/auth/me');
    record('authenticated /me works', me.res.ok && me.body.authenticated === true, `status ${me.res.status}`);

    const noCsrf = await fetch(`${BASE_URL}/api/display/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieJar },
      body: JSON.stringify({}),
    });
    record('authenticated mutation without csrf is rejected', noCsrf.status === 403, `status ${noCsrf.status}`);

    const users = await request('/api/users');
    record('user admin endpoint enforces auth/role', [200, 403].includes(users.res.status), `status ${users.res.status}`);
  } else {
    console.log('[SKIP] authenticated checks: set SMOKE_ADMIN_USER and SMOKE_ADMIN_PASSWORD');
  }

  const failed = results.filter(result => !result.pass);
  if (failed.length > 0) {
    console.error(`Security smoke failed: ${failed.length}/${results.length}`);
    process.exit(1);
  }
  console.log(`Security smoke passed: ${results.length}/${results.length}`);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
