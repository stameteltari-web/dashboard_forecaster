import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, HelpCircle, Send, XCircle } from 'lucide-react';
import { ModalWrapper } from '@/components/Modals';
import { Button } from '@/components/form';
import { useToast } from '@/context/ToastContext';

const HASIL = {
  success: { Icon: CheckCircle2, cls: 'border-emerald-200 bg-emerald-50 text-emerald-700', title: 'Status: success', toast: 'success' },
  error: { Icon: XCircle, cls: 'border-red-200 bg-red-50 text-red-700', title: 'Status: error', toast: 'error' },
  unknown: { Icon: HelpCircle, cls: 'border-amber-200 bg-amber-50 text-amber-700', title: 'Status belum pasti', toast: 'info' },
};
const jam = (iso) => new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/**
 * Konfirmasi kirim teks ke GTS atau WhatsApp dan hasilnya. Teks ditampilkan persis seperti yang dikirim.
 * tujuan: nama tujuan · benda: sebutan teksnya · cekDi: tempat memastikan bila hasilnya belum pasti · preStyle: gaya teks
 * send(force) → { status: success|error|unknown, message }
 */
export default function GtsSendModal({ title, buletin, warning, send, onClose, onDone, tujuan = 'GTS', benda = 'Buletin', cekDi = 'GTS atau BMKGsatu', preStyle }) {
  const { showToast } = useToast();
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);
  const [last, setLast] = useState(null); // pengiriman sebelumnya dengan buletin yang sama

  const run = async (force) => {
    setSending(true);
    setResult(null);
    try {
      const res = await send(force);
      setResult(res);
      setLast(null);
      showToast(`${tujuan} ${title}: ${HASIL[res.status].title.replace('Status: ', '').replace('Status ', '')}. ${res.message}`, HASIL[res.status].toast);
      onDone?.(res);
    } catch (err) {
      if (err.data?.code === 'SUDAH_DIKIRIM') setLast(err.data.last);
      else {
        // Tanpa kode HTTP berarti koneksi ke portal terputus: teks mungkin sudah terkirim.
        const status = err.status ? 'error' : 'unknown';
        const message = err.status ? err.message : 'Koneksi ke portal terputus sebelum ada jawaban.';
        setResult({ status, message });
        showToast(`${tujuan} ${title}: ${message}`, HASIL[status].toast);
      }
    } finally {
      setSending(false);
    }
  };

  const close = () => { if (!sending) onClose(); };
  const hasil = result && HASIL[result.status];

  return (
    <ModalWrapper isOpen onClose={close}>
      <div role="dialog" aria-modal="true" aria-label={`Kirim ${title} ke ${tujuan}`} className="max-h-[90vh] w-[min(36rem,calc(100vw-2rem))] space-y-4 overflow-y-auto rounded-2xl bg-surface p-5 text-ink shadow-2xl">
        <h2 className="font-display text-lg font-semibold">Kirim {title} ke {tujuan}</h2>
        <pre style={preStyle} className="whitespace-pre-wrap break-words rounded-xl border border-line bg-sunken px-3 py-2.5 font-mono text-[13px] font-semibold">{buletin}</pre>
        {warning && !result && (
          <p className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> {warning}
          </p>
        )}
        {last && (
          <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-700">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{benda} yang sama sudah dikirim {last.name ? `oleh ${last.name} ` : ''}pada {jam(last.at)} ({last.status === 'success' ? 'success' : 'belum pasti'}). Kirim lagi?</span>
          </p>
        )}
        {hasil && (
          <div role="status" className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm ${hasil.cls}`}>
            <hasil.Icon size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-display font-semibold">{hasil.title}</p>
              <p>{result.message}</p>
              {result.status === 'unknown' && <p className="mt-1">Cek di {cekDi} sebelum mengirim ulang.</p>}
            </div>
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={close} disabled={sending}>{result ? 'Tutup' : 'Batal'}</Button>
          {result?.status !== 'success' && (
            <Button variant={last ? 'warning' : 'primary'} icon={Send} loading={sending} onClick={() => run(Boolean(last))}>
              {sending ? 'Menunggu balasan n8n' : last || result ? 'Kirim ulang' : `Kirim ke ${tujuan}`}
            </Button>
          )}
        </div>
      </div>
    </ModalWrapper>
  );
}
