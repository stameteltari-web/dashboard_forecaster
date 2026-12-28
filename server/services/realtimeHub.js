/**
 * Hub realtime (Server-Sent Events) di memori: siapa sedang mengedit form apa, dan pemberitahuan data berubah.
 * Hanya mengirim pemberitahuan kecil; data tetap diambil client lewat endpoint biasa.
 * Hilang saat server restart dan hanya berlaku untuk satu instance backend.
 */
const crypto = require('crypto');

const BOOT = crypto.randomBytes(4).toString('hex');
const HEARTBEAT_MS = 25000;
const PRESENCE_TTL_MS = 150000; // client melapor tiap 60 detik; tab tersembunyi bisa terlambat
const MAX_RECENT = 100;

const streams = new Set(); // { res, cid }
const presence = new Map(); // cid → { cid, userId, name, form, kunci, label, since, seen }
const recent = []; // perubahan terakhir, untuk client yang sempat terputus
let counter = 0;

function send(res, event, data) {
  if (res.writableEnded || res.destroyed) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function broadcast(event, data) {
  streams.forEach((s) => send(s.res, event, data));
}

function listPresence() {
  return [...presence.values()].map(({ seen: _seen, ...p }) => p);
}

function addStream(res, cid) {
  const stream = { res, cid };
  streams.add(stream);
  send(res, 'hello', { presence: listPresence(), recent });
  return () => streams.delete(stream);
}

/** Pasang/perbarui status edit satu tab. target null = selesai mengedit. */
function setEditing(cid, user, target) {
  const prev = presence.get(cid);
  if (!target) {
    if (prev && prev.userId === user.id) {
      presence.delete(cid);
      broadcast('presence', listPresence());
    }
    return;
  }
  if (prev && prev.userId !== user.id) return; // id tab milik akun lain tidak boleh ditimpa
  const same = prev && prev.form === target.form && prev.kunci === target.kunci && prev.label === target.label;
  presence.set(cid, {
    cid, userId: user.id, name: user.name, ...target,
    since: prev && prev.form === target.form && prev.kunci === target.kunci ? prev.since : new Date().toISOString(),
    seen: Date.now(),
  });
  if (!same) broadcast('presence', listPresence());
}

/** Beri tahu semua client bahwa data berubah. change: { topic, form?, kunci?, label?, activity?, cid?, by? } */
function publish(change) {
  counter += 1;
  const event = { id: `${BOOT}-${counter}`, at: new Date().toISOString(), ...change };
  recent.push(event);
  if (recent.length > MAX_RECENT) recent.shift();
  broadcast('change', event);
}

const timer = setInterval(() => {
  streams.forEach((s) => { if (!s.res.writableEnded && !s.res.destroyed) s.res.write(': ping\n\n'); });
  const limit = Date.now() - PRESENCE_TTL_MS;
  let expired = false;
  presence.forEach((p, cid) => { if (p.seen < limit) { presence.delete(cid); expired = true; } });
  if (expired) broadcast('presence', listPresence());
}, HEARTBEAT_MS);
timer.unref();

module.exports = { addStream, setEditing, publish, listPresence };
