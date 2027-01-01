import React, { useState } from 'react';
import { Send } from 'lucide-react';
import api from '@/api/client';
import { FormCard, Field, Button, fieldClass } from '@/components/form';
import { useToast } from '@/context/ToastContext';
import { useMySchedule } from '@/hooks/useMySchedule';
import { checkSwap, entryLabel, isPublished, monthOf, witaToday } from '@/utils/schedule';

const valid = (date) => /^\d{4}-\d{2}-\d{2}$/.test(date);

/** Pengajuan tukar dinas: disetujui rekan dulu, lalu admin. */
export default function SwapForm({ initialDate, onSent }) {
  const { showToast } = useToast();
  const today = witaToday();
  const [form, setForm] = useState({ requesterDate: initialDate || today, targetDate: initialDate || today, targetId: '', reason: '' });
  const [sending, setSending] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const reqKey = monthOf(valid(form.requesterDate) ? form.requesterDate : today);
  const tgtKey = monthOf(valid(form.targetDate) ? form.targetDate : today);
  const req = useMySchedule(reqKey.year, reqKey.month);
  const tgt = useMySchedule(tgtKey.year, tgtKey.month);
  const failed = req.error || tgt.error;
  const issue = failed ? { error: failed } : checkSwap(form, req.data, tgt.data, today);

  const own = req.data?.myEntries.find((e) => e.duty_date === form.requesterDate);
  const peers = (tgt.data?.peers.length ? tgt.data : req.data)?.peers || [];
  const shiftOf = (id) => entryLabel(tgt.data?.peerEntries.find((e) => Number(e.user_id) === Number(id) && e.duty_date === form.targetDate));

  const submit = async (e) => {
    e.preventDefault();
    if (issue) return;
    setSending(true);
    try {
      await api.createShiftSwap({ target_id: Number(form.targetId), requester_date: form.requesterDate, target_date: form.targetDate, reason: form.reason });
      showToast('Pengajuan terkirim. Menunggu jawaban rekan.', 'success');
      setForm((f) => ({ ...f, targetId: '', reason: '' }));
      onSent();
    } catch (err) {
      showToast(err.message || 'Gagal mengajukan tukar dinas', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <FormCard title="Ajukan tukar dinas" subtitle="Disetujui rekan dulu, lalu admin">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tanggal dinas saya" htmlFor="sw-own" required hint={own ? `Shift ${entryLabel(own)}` : undefined}>
            <input id="sw-own" type="date" required min={today} className={fieldClass()} value={form.requesterDate} onChange={set('requesterDate')} />
          </Field>
          <Field label="Tanggal dinas rekan" htmlFor="sw-peer-date" required>
            <input id="sw-peer-date" type="date" required min={today} className={fieldClass()} value={form.targetDate} onChange={set('targetDate')} />
          </Field>
        </div>
        <Field label="Rekan" htmlFor="sw-peer" required hint={tgt.data && isPublished(tgt.data.schedule) ? 'Shift di samping nama = jadwal rekan pada tanggalnya.' : undefined}>
          <select id="sw-peer" required className={fieldClass()} value={form.targetId} onChange={set('targetId')}>
            <option value="">Pilih rekan</option>
            {peers.map((p) => { const s = shiftOf(p.id); return <option key={p.id} value={p.id}>{p.display_name || p.username}{s ? ` (${s})` : ''}</option>; })}
          </select>
        </Field>
        <Field label="Alasan" htmlFor="sw-reason">
          <textarea id="sw-reason" rows={2} className={fieldClass()} value={form.reason} onChange={set('reason')} />
        </Field>
        {issue && <p role={issue.error ? 'alert' : undefined} className={`text-sm ${issue.error ? 'font-semibold text-red-700' : 'text-ink-soft'}`}>{issue.error || issue.hint}</p>}
        <Button type="submit" icon={Send} loading={sending} disabled={Boolean(issue)}>Kirim pengajuan</Button>
      </form>
    </FormCard>
  );
}
