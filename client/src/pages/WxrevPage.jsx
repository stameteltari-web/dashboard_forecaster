import React, { useCallback, useEffect, useState } from 'react';
import { DownloadCloud, RefreshCw, Copy, FileText, BellRing, CheckCircle2, AlertTriangle, RadioTower } from 'lucide-react';
import api from '@/api/client';
import { useToast } from '@/context/ToastContext';
import { FormCard, Button, Badge } from '@/components/form';

const hm = (iso) => new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Makassar' });
const label = (s) => (s.name ? `${s.name}, ${s.area}` : '');

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

/** Pesan WhatsApp untuk stasiun yang belum mengirim. */
const reminderText = (title, missing) => [
  `*${title}*`,
  `Stasiun yang belum mengirim (${missing.length}):`,
  ...missing.map((s, i) => `${i + 1}. ${[s.wmo, label(s)].filter(Boolean).join(' - ')}`),
  '',
  'Mohon segera dikirim. Terima kasih.',
].join('\n');

/** embedded: tampil di modal Tools dashboard (judul sudah ada di kepala modal). */
export default function WxrevPage({ embedded = false }) {
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await api.getWxrev());
      setError('');
    } catch (err) {
      setError(err.message || 'Gagal mengambil WXREV.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  // Sudah lengkap: tidak mengambil lagi sampai 00.00 WITA, lalu otomatis mencari WXREV hari berikutnya.
  const lockedUntil = data?.complete ? data.resetAt : null;
  useEffect(() => {
    if (!lockedUntil) return undefined;
    const t = setTimeout(load, Math.max(0, Date.parse(lockedUntil) - Date.now()) + 5000);
    return () => clearTimeout(t);
  }, [lockedUntil, load]);

  const copy = async (text, what) => {
    const ok = await copyText(text);
    showToast(ok ? `${what} disalin.` : 'Gagal menyalin ke clipboard.', ok ? 'success' : 'error');
  };

  const items = data?.items || [];
  const missing = items.filter((s) => s.status === 'missing');
  const odd = items.filter((s) => s.status === 'invalid');
  const reminder = missing.length ? reminderText(data.title, missing) : '';

  return (
    <div className="max-w-[1600px] mx-auto @container p-4 md:px-6 md:py-4 space-y-4">
      <section className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {!embedded && <span className="w-11 h-11 rounded-xl bg-[#2A9DD8]/15 text-[#1A499A] flex items-center justify-center shrink-0"><DownloadCloud size={22} /></span>}
          <div className="min-w-0">
            <h1 className="font-display text-lg font-bold text-[#182168] leading-tight">{data?.title || 'Get Wxrev'}</h1>
            <p className="text-[13px] text-slate-600">
              {data ? `${items.length - missing.length} dari ${items.length} stasiun sudah mengirim · diambil ${hm(data.fetchedAt)} WITA` : 'WXREV stasiun BMKG se-NTT'}
            </p>
          </div>
        </div>
        {lockedUntil && !error ? (
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-[#3f7a2c]"><CheckCircle2 size={16} aria-hidden="true" /> Lengkap. Diambil lagi mulai 00.00 WITA.</p>
        ) : (
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={load} loading={loading}>Ambil terbaru</Button>
        )}
      </section>

      {error && (
        <p role="alert" className="rounded-xl border border-[#DD101A]/30 bg-[#DD101A]/5 px-4 py-3 text-sm font-semibold text-[#DD101A]">
          {error}{data ? ' Yang tampil di bawah adalah hasil sebelumnya.' : ''}
        </p>
      )}
      {data?.old && (
        <p className="flex gap-2 rounded-xl border border-[#FAC016]/60 bg-[#FAC016]/15 px-4 py-3 text-sm text-[#7a5a00]">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" aria-hidden="true" /> Tanggal WXREV ini lebih lama dari kemarin. Data terbaru mungkin belum tersedia.
        </p>
      )}
      {loading && !data && <p className="text-sm text-slate-600" aria-live="polite">Mengambil WXREV dari n8n…</p>}

      {data && (
        <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] items-start">
          <FormCard title="Status stasiun" icon={RadioTower} padding="px-5 py-2">
            <ul className="divide-y divide-[#E6E7E8]">
              {items.map((s) => (
                <li key={s.wmo} className="py-2 flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="text-sm text-[#182168]"><span className="font-mono font-bold">{s.wmo}</span> <span className="font-semibold">{label(s) || <span className="font-normal text-slate-600">Nama stasiun belum dipastikan</span>}</span></p>
                    {s.sandi && <p className="font-mono text-xs text-slate-600 break-words">{s.sandi}</p>}
                  </div>
                  {s.status === 'missing' ? <Badge tone="danger">Belum mengirim</Badge> : s.status === 'invalid' ? <Badge tone="warning">Cek format</Badge> : <Badge tone="success">Terkirim</Badge>}
                </li>
              ))}
            </ul>
          </FormCard>

          <div className="space-y-4 min-w-0">
            <FormCard
              title={missing.length ? `Belum mengirim (${missing.length})` : 'Semua stasiun sudah mengirim'}
              icon={missing.length ? BellRing : CheckCircle2}
              tone={missing.length ? 'danger' : 'success'}
              padding={missing.length ? 'p-4' : 'hidden'}
              actions={missing.length > 0 && <Button size="sm" icon={Copy} onClick={() => copy(reminder, 'Pemberitahuan')}>Salin pemberitahuan</Button>}
            >
              <pre style={{ fontFamily: 'system-ui, sans-serif' }} className="rounded-xl bg-[#E7F6DF] border border-[#8DC341]/40 px-4 py-3 text-[13.5px] leading-snug text-[#182168] whitespace-pre-wrap break-words">{reminder}</pre>
            </FormCard>
            <FormCard title="Teks WXREV" icon={FileText} padding="p-4" actions={<Button size="sm" variant={missing.length ? 'secondary' : 'primary'} icon={Copy} onClick={() => copy(data.text, 'WXREV')}>Salin WXREV</Button>}>
              <pre className="rounded-xl bg-[#F5F7FA] border border-[#E6E7E8] px-4 py-3 font-mono text-xs leading-relaxed text-[#182168] whitespace-pre-wrap break-words">{data.text}</pre>
              {odd.length > 0 && <p className="mt-2 text-xs text-[#7a5a00]">Bentuk kelompok tidak lazim (bukan 5 angka atau tanpa &quot;=&quot;): {odd.map((s) => s.wmo).join(', ')}.</p>}
            </FormCard>
          </div>
        </div>
      )}
    </div>
  );
}
