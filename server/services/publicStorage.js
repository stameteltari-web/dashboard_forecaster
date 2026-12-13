/**
 * publicStorage.js — Simpan file yang harus bisa diambil pihak luar (n8n, API media sosial) lewat URL publik.
 *
 * Urutan:
 *   1. Cloudflare R2 (S3-compatible) bila semua env R2_* terisi → URL dari R2_PUBLIC_BASE_URL
 *      (domain publik bucket: r2.dev atau custom domain).
 *   2. Folder server/uploads/public/ + PUBLIC_BASE_URL (mis. domain produksi portal).
 *   3. Tidak ada keduanya, atau PUBLIC_BASE_URL menunjuk localhost/jaringan privat → error 400,
 *      karena URL seperti itu tidak bisa dibuka n8n/API sosmed.
 *
 * Env (nama saja; nilai diisi di .env):
 *   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_BASE_URL,
 *   R2_ENDPOINT (opsional, default https://<account>.r2.cloudflarestorage.com), PUBLIC_BASE_URL
 */
const fs = require('fs');
const path = require('path');
const net = require('net');

const UPLOAD_ROOT = path.join(__dirname, '..', 'uploads');
const LOCAL_PUBLIC_DIR = 'public';

let s3Client = null;

function trimSlash(value) {
  return String(value || '').trim().replace(/\/+$/, '');
}

function getR2Config() {
  const accountId = String(process.env.R2_ACCOUNT_ID || '').trim();
  const cfg = {
    accountId,
    accessKeyId: String(process.env.R2_ACCESS_KEY_ID || '').trim(),
    secretAccessKey: String(process.env.R2_SECRET_ACCESS_KEY || '').trim(),
    bucket: String(process.env.R2_BUCKET || '').trim(),
    publicBaseUrl: trimSlash(process.env.R2_PUBLIC_BASE_URL),
    endpoint: trimSlash(process.env.R2_ENDPOINT) || (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : ''),
  };
  cfg.enabled = Boolean(cfg.accessKeyId && cfg.secretAccessKey && cfg.bucket && cfg.publicBaseUrl && cfg.endpoint);
  return cfg;
}

/** Host yang tidak bisa dijangkau dari internet (localhost, IP privat, *.local). */
function isNonPublicHost(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (net.isIPv4(host)) {
    const [a, b] = host.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  if (net.isIPv6(host)) return host === '::1' || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80');
  return false;
}

function getLocalPublicBase() {
  const base = trimSlash(process.env.PUBLIC_BASE_URL);
  if (!base) return { ok: false, reason: 'PUBLIC_BASE_URL kosong' };
  try {
    const u = new URL(base);
    if (!/^https?:$/.test(u.protocol)) return { ok: false, reason: 'PUBLIC_BASE_URL harus http/https' };
    if (isNonPublicHost(u.hostname)) return { ok: false, reason: `PUBLIC_BASE_URL (${u.hostname}) bukan alamat publik` };
    return { ok: true, base };
  } catch {
    return { ok: false, reason: 'PUBLIC_BASE_URL tidak valid' };
  }
}

/** Status penyimpanan publik: { mode: 'r2' | 'local' | null, reason } — tanpa nilai rahasia. */
function getPublicStorageStatus() {
  if (getR2Config().enabled) return { mode: 'r2', reason: '' };
  const local = getLocalPublicBase();
  if (local.ok) return { mode: 'local', reason: '' };
  return {
    mode: null,
    reason: `Penyimpanan publik belum dikonfigurasi: isi env R2_* (Cloudflare R2) atau PUBLIC_BASE_URL berdomain publik (${local.reason}).`,
  };
}

function sanitizeKey(key) {
  const clean = String(key || '')
    .split('/')
    .map((part) => part.replace(/[^A-Za-z0-9._-]+/g, '_'))
    .filter((part) => part && part !== '.' && part !== '..')
    .join('/');
  if (!clean) throw new Error('Key penyimpanan kosong');
  return clean;
}

function getS3Client(cfg) {
  if (!s3Client) {
    const { S3Client } = require('@aws-sdk/client-s3');
    s3Client = new S3Client({
      region: 'auto',
      endpoint: cfg.endpoint,
      credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
      forcePathStyle: true,
    });
  }
  return s3Client;
}

/**
 * Simpan buffer dan kembalikan { url, key, mode }.
 * URL diberi ?v=<timestamp> agar CDN/API sosmed tidak memakai salinan lama bila file ditimpa.
 */
async function putPublicObject(key, buffer, contentType = 'application/octet-stream') {
  const safeKey = sanitizeKey(key);
  const version = Date.now();
  const cfg = getR2Config();

  if (cfg.enabled) {
    const { PutObjectCommand } = require('@aws-sdk/client-s3');
    await getS3Client(cfg).send(new PutObjectCommand({
      Bucket: cfg.bucket,
      Key: safeKey,
      Body: buffer,
      ContentType: contentType,
      CacheControl: 'public, max-age=300',
    }));
    return { url: `${cfg.publicBaseUrl}/${safeKey}?v=${version}`, key: safeKey, mode: 'r2' };
  }

  const local = getLocalPublicBase();
  if (!local.ok) {
    const err = new Error(getPublicStorageStatus().reason);
    err.status = 400;
    throw err;
  }
  const filePath = path.join(UPLOAD_ROOT, LOCAL_PUBLIC_DIR, ...safeKey.split('/'));
  if (!filePath.startsWith(path.join(UPLOAD_ROOT, LOCAL_PUBLIC_DIR) + path.sep)) throw new Error('Path penyimpanan tidak valid');
  await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
  await fs.promises.writeFile(filePath, buffer);
  return { url: `${local.base}/uploads/${LOCAL_PUBLIC_DIR}/${safeKey}?v=${version}`, key: safeKey, mode: 'local' };
}

module.exports = {
  getPublicStorageStatus,
  putPublicObject,
  isNonPublicHost,
  sanitizeKey,
};
