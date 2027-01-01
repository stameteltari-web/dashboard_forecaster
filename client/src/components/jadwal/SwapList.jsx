import React, { useState } from 'react';
import { ArrowLeftRight, Check, X } from 'lucide-react';
import api from '@/api/client';
import { FormCard, Badge, Button } from '@/components/form';
import { useToast } from '@/context/ToastContext';
import { shortDate } from '@/utils/schedule';

const STATUS = {
  PENDING_PEER: { tone: 'warning', label: 'Menunggu rekan' },
  PENDING_ADMIN: { tone: 'info', label: 'Menunggu admin' },
  APPROVED: { tone: 'success', label: 'Disetujui' },
  REJECTED_PEER: { tone: 'danger', label: 'Ditolak rekan' },
  REJECTED_ADMIN: { tone: 'danger', label: 'Ditolak admin' },
  CANCELLED: { tone: 'neutral', label: 'Dibatalkan' },
};

function Swap({ s, children }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <div className="min-w-0 text-sm text-ink">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span><strong className="font-semibold">{s.requester_name}</strong>: {s.requester_shift_code}, {shortDate(s.requester_date)}</span>
          <ArrowLeftRight size={14} className="shrink-0 text-ink-soft" aria-label="ditukar dengan" />
          <span><strong className="font-semibold">{s.target_name}</strong>: {s.target_shift_code}, {shortDate(s.target_date)}</span>
        </p>
        {s.reason && <p className="mt-1 text-ink-soft">Alasan: {s.reason}</p>}
        {s.admin_note && <p className="mt-1 text-ink-soft">Catatan admin: {s.admin_note}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </li>
  );
}

/** Permintaan yang perlu dijawab dan riwayat pengajuan milik akun sendiri. */
export default function SwapList({ userId, items, loading, error, onChanged }) {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(null);
  const run = async (id, action, message) => {
    setBusy(id);
    try {
      await action();
      showToast(message, 'success');
    } catch (err) {
      showToast(err.message || 'Gagal memproses tukar dinas', 'error');
    } finally {
      setBusy(null);
      onChanged();
    }
  };
  const incoming = items.filter((s) => s.target_id === userId && s.status === 'PENDING_PEER');
  const rest = items.filter((s) => !incoming.includes(s));

  return (
    <div className="space-y-4">
      <FormCard title="Perlu jawaban Anda" padding="">
        {incoming.length ? (
          <ul className="divide-y divide-line">
            {incoming.map((s) => (
              <Swap key={s.id} s={s}>
                <Button size="sm" variant="success" icon={Check} disabled={busy === s.id} onClick={() => run(s.id, () => api.respondShiftSwapPeer(s.id, 'APPROVE'), 'Disetujui. Menunggu persetujuan admin.')}>Setujui</Button>
                <Button size="sm" variant="secondary" icon={X} disabled={busy === s.id} onClick={() => window.confirm(`Tolak permintaan tukar dinas dari ${s.requester_name}?`) && run(s.id, () => api.respondShiftSwapPeer(s.id, 'REJECT'), 'Permintaan ditolak.')}>Tolak</Button>
              </Swap>
            ))}
          </ul>
        ) : <p className="px-5 py-5 text-sm text-ink-soft">{loading ? 'Memuat…' : error || 'Tidak ada permintaan yang menunggu jawaban Anda.'}</p>}
      </FormCard>
      <FormCard title="Riwayat pengajuan" padding="">
        {rest.length ? (
          <ul className="divide-y divide-line">
            {rest.map((s) => {
              const st = STATUS[s.status] || { tone: 'neutral', label: s.status };
              return (
                <Swap key={s.id} s={s}>
                  <Badge tone={st.tone}>{st.label}</Badge>
                  {s.requester_id === userId && s.status.startsWith('PENDING') && (
                    <Button size="sm" variant="ghost" disabled={busy === s.id} onClick={() => window.confirm('Batalkan pengajuan ini?') && run(s.id, () => api.cancelShiftSwap(s.id), 'Pengajuan dibatalkan.')}>Batalkan</Button>
                  )}
                </Swap>
              );
            })}
          </ul>
        ) : <p className="px-5 py-5 text-sm text-ink-soft">{loading ? 'Memuat…' : 'Belum ada riwayat tukar dinas.'}</p>}
      </FormCard>
    </div>
  );
}
