import React, { useEffect, useRef, useState } from 'react';
import { Play, Save, Upload } from 'lucide-react';
import { ModalWrapper } from '@/components/Modals';
import { Button } from '@/components/form';
import { useToast } from '@/context/ToastContext';
import { CLIP_MAX_MB, CLIP_MAX_SECONDS, prepareClip } from '@/utils/alarmClip';
import { ALARM_SOUNDS, CUSTOM_ID, VOLUME_MIN, previewAlarmSound, stopPreview } from '@/utils/alarmSound';
import { loadClip, readLocalSound, saveAlarmSound } from '@/utils/alarmSoundPreference';

/** Pilihan bunyi dan volume alarm untuk akun yang sedang login. */
export default function AlarmSoundModal({ userId, onClose }) {
  const { showToast } = useToast();
  const [sound, setSound] = useState(() => readLocalSound(userId));
  const [saving, setSaving] = useState(false);
  const [upload, setUpload] = useState(null); // file baru yang belum disimpan
  const [clip, setClip] = useState(null); // AudioBuffer untuk didengarkan
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);
  const hasClip = Boolean(upload || sound.clip);

  useEffect(() => stopPreview, []);

  const choose = (patch) => {
    const next = { ...sound, ...patch };
    setSound(next);
    return next;
  };

  const listen = async (next) => {
    if (next.bunyi !== CUSTOM_ID || clip) { previewAlarmSound(next, clip); return; }
    try {
      const loaded = await loadClip(next.clip);
      setClip(loaded);
      previewAlarmSound(next, loaded);
    } catch {
      setError('Bunyi unggahan gagal dimuat. Coba lagi, atau unggah ulang.');
    }
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setReading(true);
    setError('');
    try {
      const result = await prepareClip(file);
      setUpload(result);
      setClip(result.clip);
      previewAlarmSound(choose({ bunyi: CUSTOM_ID, nama: result.nama }), result.clip);
    } catch (err) {
      setError(err.message);
    } finally {
      setReading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const synced = await saveAlarmSound(userId, sound, upload, clip);
      showToast(synced ? 'Bunyi alarm disimpan untuk akun Anda.' : 'Bunyi alarm disimpan di browser ini saja. Database belum diperbarui admin.', synced ? 'success' : 'info');
      onClose();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan bunyi alarm', 'error');
      setSaving(false);
    }
  };

  return (
    <ModalWrapper isOpen onClose={onClose} zIndex="z-[10002]">
      <div role="dialog" aria-modal="true" aria-labelledby="alarm-sound-title" className="max-h-[90vh] w-[min(28rem,calc(100vw-2rem))] space-y-4 overflow-y-auto rounded-2xl bg-surface p-5 text-ink shadow-2xl">
        <div>
          <h2 id="alarm-sound-title" className="font-display text-lg font-semibold">Bunyi Alarm</h2>
          <p className="text-sm text-ink-soft">Hanya untuk akun Anda. Klik bunyi untuk mendengarkan.</p>
        </div>
        <div role="radiogroup" aria-label="Pilihan bunyi" className="grid grid-cols-2 gap-2">
          {ALARM_SOUNDS.map((s) => (
            <label key={s.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 ${sound.bunyi === s.id ? 'border-accent bg-accent/10' : 'border-line'}`}>
              <input
                type="radio"
                name="bunyi-alarm"
                checked={sound.bunyi === s.id}
                onChange={() => listen(choose({ bunyi: s.id }))}
                className="h-4 w-4 accent-[#1A499A]"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">{s.label}</span>
                <span className="block text-xs text-ink-soft">{s.note}</span>
              </span>
            </label>
          ))}
          <div className={`col-span-2 flex items-center gap-3 rounded-xl border px-3 py-2.5 ${sound.bunyi === CUSTOM_ID ? 'border-accent bg-accent/10' : 'border-line'}`}>
            <label className={`flex min-w-0 flex-1 items-center gap-3 ${hasClip ? 'cursor-pointer' : ''}`}>
              <input
                type="radio"
                name="bunyi-alarm"
                checked={sound.bunyi === CUSTOM_ID}
                disabled={!hasClip}
                onChange={() => listen(choose({ bunyi: CUSTOM_ID }))}
                className="h-4 w-4 accent-[#1A499A]"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">Bunyi sendiri</span>
                <span className="block truncate text-xs text-ink-soft">{hasClip ? sound.nama || 'File unggahan Anda' : 'Belum ada file'}</span>
              </span>
            </label>
            <Button variant="secondary" size="sm" icon={Upload} loading={reading} onClick={() => fileRef.current?.click()}>{hasClip ? 'Ganti file' : 'Unggah'}</Button>
            <input ref={fileRef} type="file" accept="audio/*,.mp3,.wav,.ogg,.m4a" onChange={handleFile} className="hidden" aria-label="File bunyi alarm" />
          </div>
        </div>
        <p className="text-xs text-ink-soft">
          File MP3, WAV, OGG, atau M4A, maks. {CLIP_MAX_MB} MB. Yang dipakai {CLIP_MAX_SECONDS} detik pertama, lalu dikecilkan otomatis.
        </p>
        {upload?.dipotong && <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-ink">File ini lebih dari {CLIP_MAX_SECONDS} detik, jadi hanya {CLIP_MAX_SECONDS} detik pertama yang dipakai.</p>}
        {error && <p role="alert" className="text-sm text-[#DD101A]">{error}</p>}
        <label className="block text-sm font-semibold">
          <span className="flex justify-between"><span>Volume</span><span>{sound.volume}%</span></span>
          <input
            type="range"
            min={VOLUME_MIN}
            max="100"
            step="5"
            value={sound.volume}
            onChange={(e) => choose({ volume: Number(e.target.value) })}
            className="mt-2 w-full accent-[#1A499A]"
          />
          <span className="block text-xs font-normal text-ink-soft">Paling kecil {VOLUME_MIN}%. Untuk mendiamkan alarm, pakai tombol Mute saat berbunyi.</span>
        </label>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" size="sm" icon={Play} onClick={() => listen(sound)} className="mr-auto">Dengarkan</Button>
          <Button variant="ghost" size="sm" onClick={onClose}>Batal</Button>
          <Button variant="success" size="sm" icon={Save} loading={saving} onClick={handleSave}>Simpan</Button>
        </div>
      </div>
    </ModalWrapper>
  );
}
