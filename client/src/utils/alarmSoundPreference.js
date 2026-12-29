import api from '@/api/client';
import { decodeClip } from '@/utils/alarmClip';
import { CUSTOM_ID, normalizeSound, setAlarmSound } from '@/utils/alarmSound';

// Pilihan bunyi per akun. Sumbernya server; salinan di browser dipakai saat server belum menjawab
// dan sebelum migration 040 dijalankan. File unggahan selalu di server.
const keyOf = (userId) => `alarmSound:v1:${userId}`;

export function readLocalSound(userId) {
  try { return normalizeSound(JSON.parse(localStorage.getItem(keyOf(userId)))); } catch { return normalizeSound(null); }
}

function writeLocal(userId, sound) {
  try { localStorage.setItem(keyOf(userId), JSON.stringify(sound)); } catch { /* tetap berlaku di tab ini */ }
}

export const loadClip = async (version) => decodeClip(await (await api.getAlarmClip(version)).arrayBuffer());

/** Pasang bunyi akun ini, dan ikuti perubahan dari tab lain. Mengembalikan fungsi pembersih. */
export function watchAlarmSound(userId) {
  let active = true;
  const applySound = async (sound) => {
    setAlarmSound(sound);
    if (sound.bunyi !== CUSTOM_ID || !sound.clip) return;
    const clip = await loadClip(sound.clip).catch(() => null);
    if (active && clip) setAlarmSound(sound, clip);
  };
  setAlarmSound(readLocalSound(userId), null);
  api.getAlarmSound()
    .then((r) => {
      if (!active) return;
      const sound = normalizeSound({ ...(r.sound || readLocalSound(userId)), clip: r.clip });
      writeLocal(userId, sound);
      applySound(sound);
    })
    .catch(() => { if (active) applySound(readLocalSound(userId)); });
  const onStorage = (e) => { if (e.key === keyOf(userId)) applySound(readLocalSound(userId)); };
  window.addEventListener('storage', onStorage);
  return () => { active = false; window.removeEventListener('storage', onStorage); };
}

/**
 * Simpan pilihan; upload = hasil prepareClip bila ada file baru.
 * true = mengikuti akun di semua komputer; false = pilihannya baru tersimpan di browser ini.
 */
export async function saveAlarmSound(userId, sound, upload, clip) {
  if (upload) await api.uploadAlarmClip(upload.blob);
  const res = await api.saveAlarmSound({ bunyi: sound.bunyi, volume: sound.volume, nama: sound.nama });
  const saved = normalizeSound({ ...res.sound, clip: res.clip });
  setAlarmSound(saved, clip || undefined);
  writeLocal(userId, saved);
  return res.ready;
}
