/**
 * Validasi URL untuk proxy aset (allowlist host, HTTPS, tolak jaringan privat).
 * Dipindahkan apa adanya dari routes/assets.js agar bisa dipakai ulang (cek gambar fenomena infografis).
 */
const pool = require('../db');
const net = require('net');
const dns = require('dns').promises;

const ALLOWED_PROXY_HOSTS = (process.env.ASSET_PROXY_ALLOWED_HOSTS || '')
  .split(',')
  .map(host => host.trim().toLowerCase())
  .filter(Boolean);

const MAX_PROXY_BYTES = Number(process.env.ASSET_PROXY_MAX_BYTES || 5 * 1024 * 1024);

const DOMAIN_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

function normalizeAllowedHost(rawHost) {
  if (typeof rawHost !== 'string') return null;
  let candidate = rawHost.trim().toLowerCase();
  if (!candidate) return null;

  if (candidate.includes('://')) {
    try {
      candidate = new URL(candidate).hostname.toLowerCase();
    } catch {
      return null;
    }
  } else {
    candidate = candidate.split('/')[0].split(':')[0].trim();
  }

  if (
    !candidate ||
    candidate === 'localhost' ||
    candidate.endsWith('.localhost') ||
    net.isIP(candidate) !== 0 ||
    !DOMAIN_REGEX.test(candidate)
  ) {
    return null;
  }
  return candidate;
}

function parseAllowedHostList(list) {
  if (!Array.isArray(list)) return { hosts: [], invalid: [] };
  const hosts = [];
  const invalid = [];
  const seen = new Set();

  for (const raw of list) {
    if (typeof raw === 'string' && !raw.trim()) continue;
    const normalized = normalizeAllowedHost(raw);
    if (!normalized) {
      invalid.push(String(raw));
      continue;
    }
    if (!seen.has(normalized)) {
      seen.add(normalized);
      hosts.push(normalized);
    }
  }
  return { hosts, invalid };
}

async function getDbAllowedHosts() {
  try {
    const { rows } = await pool.query('SELECT allowed_hosts FROM assets LIMIT 1');
    const raw = rows[0]?.allowed_hosts;
    if (!Array.isArray(raw)) return [];
    return raw.map(normalizeAllowedHost).filter(Boolean);
  } catch {
    return [];
  }
}

async function getEffectiveAllowedHosts() {
  const dbHosts = await getDbAllowedHosts();
  return Array.from(new Set([...ALLOWED_PROXY_HOSTS, ...dbHosts]));
}

function isPrivateIPv4(address) {
  const parts = address.split('.').map(Number);
  if (parts.length !== 4 || parts.some(n => Number.isNaN(n))) return true;
  const [a, b] = parts;
  return (
    a === 10 ||
    a === 127 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254) ||
    a === 0
  );
}

function isPrivateIPv6(address) {
  const normalized = address.toLowerCase();
  return normalized === '::1' || normalized.startsWith('fc') || normalized.startsWith('fd') || normalized.startsWith('fe80');
}

async function validateProxyUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch (err) {
    const e = new Error('URL tidak valid');
    e.statusCode = 400;
    throw e;
  }

  if (parsed.protocol !== 'https:') {
    const e = new Error('Hanya URL HTTPS yang diizinkan');
    e.statusCode = 400;
    throw e;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
    const e = new Error('Host lokal tidak diizinkan');
    e.statusCode = 400;
    throw e;
  }

  const effectiveAllowedHosts = await getEffectiveAllowedHosts();
  if (
    effectiveAllowedHosts.length > 0 &&
    !effectiveAllowedHosts.some(host => hostname === host || hostname.endsWith(`.${host}`))
  ) {
    const e = new Error('Host tidak termasuk allowlist');
    e.statusCode = 400;
    throw e;
  }

  const records = await dns.lookup(hostname, { all: true });
  if (records.some(record =>
    (record.family === 4 && isPrivateIPv4(record.address)) ||
    (record.family === 6 && isPrivateIPv6(record.address))
  )) {
    const e = new Error('Private network target tidak diizinkan');
    e.statusCode = 400;
    throw e;
  }

  return parsed;
}

/**
 * Unduh gambar dengan fetch bawaan Node. Batas: tanpa redirect, timeout 20 detik,
 * ukuran maks. MAX_PROXY_BYTES, Content-Type harus image/*.
 * @returns {Promise<{ buffer: Buffer, contentType: string, lastModified: string|null }>}
 */
async function downloadImage(url) {
  const fail = (message, statusCode) => Object.assign(new Error(message), { statusCode });
  let response;
  try {
    response = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(20000),
      headers: { 'User-Agent': 'PortalForecaster/1.0', Accept: 'image/*,*/*;q=0.8' },
    });
  } catch (err) {
    throw fail(err.name === 'TimeoutError' ? 'Sumber tidak merespons (timeout 20 detik)' : `Gagal menghubungi sumber: ${err.message}`, 504);
  }
  if (response.status >= 300 && response.status < 400) throw fail(`Sumber mengalihkan (HTTP ${response.status}); redirect tidak diizinkan`, 502);
  if (!response.ok) throw fail(`Sumber menolak permintaan (HTTP ${response.status})`, 502);

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.startsWith('image/')) {
    response.body?.cancel().catch(() => {});
    throw fail('Content-Type bukan image', 400);
  }
  const tooBig = () => fail(`Ukuran gambar melebihi batas ${MAX_PROXY_BYTES} byte (ASSET_PROXY_MAX_BYTES)`, 413);
  const declared = Number(response.headers.get('content-length') || 0);
  if (declared > MAX_PROXY_BYTES) {
    response.body?.cancel().catch(() => {});
    throw tooBig();
  }

  const chunks = [];
  let total = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_PROXY_BYTES) {
      reader.cancel().catch(() => {});
      throw tooBig();
    }
    chunks.push(Buffer.from(value));
  }
  const modified = new Date(response.headers.get('last-modified') || NaN);
  return {
    buffer: Buffer.concat(chunks),
    contentType,
    lastModified: Number.isNaN(modified.getTime()) ? null : modified.toISOString(),
  };
}

module.exports = {
  ALLOWED_PROXY_HOSTS,
  normalizeAllowedHost,
  parseAllowedHostList,
  getEffectiveAllowedHosts,
  validateProxyUrl,
  downloadImage,
};
