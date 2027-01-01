import React, { useRef, useState } from 'react';
import { KeyRound, Minus, Plus, Save, Upload, Volume2 } from 'lucide-react';
import api from '@/api/client';
import AlarmSoundModal from '@/components/alarm/AlarmSoundModal';
import { FormCard, Field, Button, SegmentedTabs, fieldClass } from '@/components/form';
import { useDashboardMode } from '@/context/DashboardModeContext';
import { useToast } from '@/context/ToastContext';
import { useDisplayPreferences } from '@/hooks/useDisplayPreferences';
import { DASHBOARD_MODES, MODE_LABEL } from '@/utils/dashboardMode';

const MAX_BYTES = 2 * 1024 * 1024;

/** paper: dasar putih tetap, supaya tinta tanda tangan terbaca di mode gelap. */
function ImageUpload({ label, hint, src, imgClass, paper, onUpload }) {
  const { showToast } = useToast();
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const change = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_BYTES) { showToast('Ukuran gambar maksimal 2 MB', 'error'); return; }
    setBusy(true);
    try {
      await onUpload(file);
      showToast(`${label} diperbarui`, 'success');
    } catch (err) {
      showToast(err.message || `Gagal mengunggah ${label.toLowerCase()}`, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <p className="font-display text-xs font-semibold text-ink-soft">{label}</p>
      <div className="mt-1.5 flex items-center gap-4">
        <div className={`flex h-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line ${imgClass}`} style={paper ? { backgroundColor: '#fff' } : undefined}>
          {src ? <img src={src} alt={label} className="h-full w-full object-[inherit]" /> : <span className="px-2 text-xs text-slate-500">Belum ada</span>}
        </div>
        <div>
          <Button size="sm" variant="secondary" icon={Upload} loading={busy} onClick={() => ref.current.click()}>{src ? 'Ganti' : 'Unggah'}</Button>
          <p className="mt-1 text-xs text-ink-soft">{hint}</p>
        </div>
      </div>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label={label} onChange={change} />
    </div>
  );
}

function ProfileForm({ profile, onChanged }) {
  const { showToast } = useToast();
  const [form, setForm] = useState({ display_name: profile.display_name || '', nip: profile.nip || '', motto: profile.motto || '' });
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateProfile({ display_name: form.display_name.trim(), nip: form.nip.trim(), motto: form.motto.trim() });
      showToast('Profil disimpan', 'success');
      onChanged();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan profil', 'error');
    } finally {
      setSaving(false);
    }
  };
  const upload = (key, send) => async (file) => {
    const data = new FormData();
    data.append(key, file);
    await send(data);
    onChanged();
  };
  return (
    <FormCard title="Edit profil">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Nama" htmlFor="pf-name" required hint="Dipakai untuk mencocokkan TAF, METAR, dan dokumen Anda. Mengubahnya bisa memisahkan performa lama.">
          <input id="pf-name" required className={fieldClass()} value={form.display_name} onChange={set('display_name')} />
        </Field>
        <Field label="NIP" htmlFor="pf-nip"><input id="pf-nip" inputMode="numeric" className={fieldClass()} value={form.nip} onChange={set('nip')} /></Field>
        <Field label="Motto" htmlFor="pf-motto"><textarea id="pf-motto" rows={2} className={fieldClass()} value={form.motto} onChange={set('motto')} /></Field>
        <Button type="submit" variant="success" icon={Save} loading={saving}>Simpan profil</Button>
      </form>
      <div className="mt-6 space-y-5 border-t border-line pt-5">
        <ImageUpload label="Foto profil" hint="JPG, PNG, atau WEBP, maksimal 2 MB." src={profile.avatar_path} imgClass="w-20 bg-sunken object-cover" onUpload={upload('avatar', api.uploadAvatar)} />
        <ImageUpload label="Tanda tangan" hint="PNG transparan paling rapi di PDF. Maksimal 2 MB." src={profile.ttd_path} imgClass="w-36 object-contain p-1" paper onUpload={upload('ttd', api.uploadProfileTtd)} />
      </div>
    </FormCard>
  );
}

function PasswordForm({ username }) {
  const { showToast } = useToast();
  const EMPTY = { current: '', next: '', confirm: '' };
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const mismatch = Boolean(form.confirm) && form.next !== form.confirm;
  const short = Boolean(form.next) && form.next.length < 6;
  const submit = async (e) => {
    e.preventDefault();
    if (mismatch || short) return;
    setSaving(true);
    try {
      await api.updateProfile({ current_password: form.current, new_password: form.next });
      showToast('Password diganti', 'success');
      setForm(EMPTY);
    } catch (err) {
      showToast(err.message || 'Gagal mengganti password', 'error');
    } finally {
      setSaving(false);
    }
  };
  return (
    <FormCard title="Ganti password">
      <form onSubmit={submit} className="space-y-4">
        <input type="text" name="username" autoComplete="username" value={username} readOnly hidden />
        <Field label="Password lama" htmlFor="pw-old" required><input id="pw-old" type="password" autoComplete="current-password" required className={fieldClass()} value={form.current} onChange={set('current')} /></Field>
        <Field label="Password baru" htmlFor="pw-new" required hint="Minimal 6 karakter" error={short ? 'Minimal 6 karakter' : undefined}><input id="pw-new" type="password" autoComplete="new-password" required className={fieldClass({ invalid: short })} value={form.next} onChange={set('next')} /></Field>
        <Field label="Ulangi password baru" htmlFor="pw-again" required error={mismatch ? 'Tidak sama dengan password baru' : undefined}><input id="pw-again" type="password" autoComplete="new-password" required className={fieldClass({ invalid: mismatch })} value={form.confirm} onChange={set('confirm')} /></Field>
        <Button type="submit" icon={KeyRound} loading={saving} disabled={mismatch || short}>Ganti password</Button>
      </form>
    </FormCard>
  );
}

function Row({ label, hint, children }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
      <div><p className="text-sm font-semibold text-ink">{label}</p>{hint && <p className="text-xs text-ink-soft">{hint}</p>}</div>
      {children}
    </div>
  );
}

function Preferences({ userId }) {
  const { mode, setMode } = useDashboardMode();
  const { fontSize, dark, changeSize, resetSize, toggleDark } = useDisplayPreferences();
  const [soundOpen, setSoundOpen] = useState(false);
  return (
    <FormCard title="Preferensi">
      <div className="divide-y divide-line">
        <Row label="Dashboard" hint={mode === 'observer' ? 'Alarm produk forecaster tidak berbunyi.' : 'Alarm produk berbunyi sesuai jamnya.'}>
          <SegmentedTabs size="sm" value={mode} onChange={setMode} items={DASHBOARD_MODES.map((id) => ({ id, label: MODE_LABEL[id] }))} />
        </Row>
        <Row label="Bunyi alarm" hint="Mengikuti akun ini"><Button size="sm" variant="secondary" icon={Volume2} onClick={() => setSoundOpen(true)}>Atur bunyi</Button></Row>
        <Row label="Ukuran huruf" hint="Di browser ini">
          <div className="flex items-center gap-1">
            <Button size="sm" variant="secondary" icon={Minus} aria-label="Kecilkan huruf" onClick={() => changeSize(-1)} />
            <button type="button" onClick={resetSize} title="Kembalikan ukuran bawaan" className="w-14 text-center font-mono text-sm text-ink">{fontSize}px</button>
            <Button size="sm" variant="secondary" icon={Plus} aria-label="Besarkan huruf" onClick={() => changeSize(1)} />
          </div>
        </Row>
        <Row label="Tampilan" hint="Di browser ini">
          <SegmentedTabs size="sm" value={dark ? 'gelap' : 'terang'} onChange={(v) => (v === 'gelap') !== dark && toggleDark()} items={[{ id: 'terang', label: 'Terang' }, { id: 'gelap', label: 'Gelap' }]} />
        </Row>
      </div>
      {soundOpen && <AlarmSoundModal userId={userId} onClose={() => setSoundOpen(false)} />}
    </FormCard>
  );
}

export default function SettingsTab({ profile, onChanged }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <ProfileForm profile={profile} onChanged={onChanged} />
      <div className="space-y-4"><PasswordForm username={profile.username} /><Preferences userId={profile.id} /></div>
    </div>
  );
}
