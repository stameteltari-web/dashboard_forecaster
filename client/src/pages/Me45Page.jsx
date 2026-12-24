import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Database, RefreshCw, Copy, FileSpreadsheet, Table2, AlertTriangle, ScrollText } from 'lucide-react';
import api from '@/api/client';
import { useToast } from '@/context/ToastContext';
import { FormCard, Field, Button, fieldClass } from '@/components/form';

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const pad2 = (n) => String(n).padStart(2, '0');
const todayUtc = () => new Date().toISOString().slice(0, 10);
const dmy = (iso) => iso.split('-').reverse().join('/');
const hm = (iso) => new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Makassar' });
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
// Tahun/bulan/hari/LT sama untuk semua baris; di layar cukup di judul.
const HIDDEN = new Set(['year', 'month', 'day', 'lt', 'gmt']);

/** Salin sebagai tabel: format teks di HTML membuat Excel mempertahankan nol di depan ("0145"). */
async function copyTable(rows) {
  const text = rows.map((r) => r.join('\t')).join('\n');
  const html = `<table>${rows.map((r) => `<tr>${r.map((v) => `<td style='mso-number-format:"\\@"'>${esc(v)}</td>`).join('')}</tr>`).join('')}</table>`;
  try {
    await navigator.clipboard.write([new ClipboardItem({
      'text/html': new Blob([html], { type: 'text/html' }),
      'text/plain': new Blob([text], { type: 'text/plain' }),
    })]);
    return true;
  } catch {
    // Portal tanpa HTTPS tidak punya Clipboard API: salin lewat event copy.
    let done = false;
    const onCopy = (e) => {
      e.preventDefault();
      e.clipboardData.setData('text/html', html);
      e.clipboardData.setData('text/plain', text);
      done = true;
    };
    document.addEventListener('copy', onCopy);
    document.execCommand('copy');
    document.removeEventListener('copy', onCopy);
    return done;
  }
}

/** embedded: tampil di modal Tools dashboard (judul sudah ada di kepala modal). */
export default function Me45Page({ embedded = false }) {
  const { showToast } = useToast();
  const [form, setForm] = useState(() => ({ date: todayUtc(), from: 0, to: 23 }));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (range, byUser = false) => {
    setLoading(true);
    try {
      const res = await api.getMe45(range);
      setData(res);
      setError(res.warning || '');
      if (!byUser || res.warning) return;
      const added = res.added.map(pad2).join(', ');
      if (range.refresh) showToast('Semua data diambil ulang.', 'success');
      else if (added) showToast(`Data jam ${added} UTC ditambahkan.`, 'success');
      else showToast('Belum ada data baru.', 'info');
    } catch (err) {
      setData((d) => (d?.date === range.date ? d : null));
      setError(err.message || 'Gagal mengambil data synop.');
    } finally {
      setLoading(false);
    }
  }, [showToast]);
  useEffect(() => { load({ date: todayUtc(), from: 0, to: 23 }); }, [load]);

  const set = (patch) => setForm((f) => {
    const next = { ...f, ...patch };
    if (next.from > next.to) { if ('from' in patch) next.to = next.from; else next.from = next.to; }
    return next;
  });

  const { ok, missing, noted, columns } = useMemo(() => {
    const rows = data?.rows || [];
    return {
      ok: rows.filter((r) => r.status === 'ok'),
      missing: rows.filter((r) => r.status === 'missing'),
      noted: rows.filter((r) => r.notes.length),
      columns: data ? [...data.columns.filter((c) => !HIDDEN.has(c.key)), ...data.extraColumns.map((c) => ({ ...c, extra: true }))] : [],
    };
  }, [data]);
  const range = data && { date: data.date, from: data.from, to: data.to };
  const changed = data && (form.date !== data.date || form.from !== data.from || form.to !== data.to);
  // Jam sebelum ini sudah tersimpan; server hanya meminta sisanya ke n8n.
  const nextGmt = !changed && ok.length > 0 ? data.rows.find((r) => r.status !== 'ok')?.gmt : null;
  const notes = Object.fromEntries(noted.map((r) => [r.gmt, r.notes]));

  const copy = async () => {
    const rows = data.rows.filter((r) => r.status !== 'pending').map((r) => data.columns.map((c) => r.cells[c.key] ?? ''));
    const done = await copyTable(rows);
    showToast(done ? `${rows.length} baris disalin. Tempel di kolom Year pada Excel ME45.` : 'Gagal menyalin ke clipboard.', done ? 'success' : 'error');
  };
  const download = async () => {
    setExporting(true);
    try {
      const { blob, fileName } = await api.downloadMe45Excel(range);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err) {
      showToast(err.message || 'Gagal mengunduh Excel.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const hourSelect = (key, id) => (
    <select id={id} className={fieldClass()} value={form[key]} onChange={(e) => set({ [key]: Number(e.target.value) })}>
      {HOURS.map((h) => <option key={h} value={h}>{pad2(h)}.00</option>)}
    </select>
  );

  return (
    <div className="max-w-[1600px] mx-auto p-4 md:px-6 md:py-4 space-y-4">
      <section className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm px-4 py-3 flex flex-wrap items-end justify-between gap-3">
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (form.date) load(form, true); }}>
          {!embedded && <span className="hidden sm:flex w-11 h-11 rounded-xl bg-[#2A9DD8]/15 text-[#1A499A] items-center justify-center shrink-0"><Database size={22} /></span>}
          <Field label="Tanggal (UTC)" htmlFor="me45-date"><input id="me45-date" type="date" required max={todayUtc()} className={fieldClass()} value={form.date} onChange={(e) => set({ date: e.target.value })} /></Field>
          <Field label="Dari jam" htmlFor="me45-from">{hourSelect('from', 'me45-from')}</Field>
          <Field label="Sampai jam" htmlFor="me45-to">{hourSelect('to', 'me45-to')}</Field>
          <Button type="submit" variant={data && !changed ? 'secondary' : 'primary'} icon={RefreshCw} loading={loading}>{nextGmt ? `Ambil mulai jam ${nextGmt}` : 'Ambil data'}</Button>
          {ok.length > 0 && !changed && <Button type="button" variant="ghost" onClick={() => load({ ...form, refresh: true }, true)} disabled={loading}>Ambil ulang semua</Button>}
        </form>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon={FileSpreadsheet} onClick={download} loading={exporting} disabled={!ok.length || loading}>Unduh Excel</Button>
          <Button icon={Copy} onClick={copy} disabled={!ok.length || loading}>Salin untuk Excel</Button>
        </div>
      </section>

      {error && <p role="alert" className="rounded-xl border border-[#DD101A]/30 bg-[#DD101A]/5 px-4 py-3 text-sm font-semibold text-[#DD101A]">{error}</p>}
      {loading && !data && <p className="text-sm text-slate-600" aria-live="polite">Mengambil sandi synop dari n8n…</p>}
      {data && !ok.length && (
        <p role="status" className="flex gap-2 rounded-xl border border-[#FAC016]/60 bg-[#FAC016]/15 px-4 py-3 text-sm text-[#7a5a00]">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
          <span>Tidak ada data synop untuk {dmy(data.date)}.{data.otherDates.length > 0 && ` n8n mengirim data tanggal ${data.otherDates.map(dmy).join(', ')}, bukan tanggal yang diminta.`}</span>
        </p>
      )}

      {data && ok.length > 0 && (
        <>
          <FormCard
            title={`ME.45 ${dmy(data.date)}`}
            icon={Table2}
            padding="p-0"
            actions={<p className="text-[13px] text-slate-600">{ok.length} dari {data.rows.length} jam ada · diambil {hm(data.fetchedAt)} WITA</p>}
          >
            {missing.length > 0 && (
              <p className="px-5 py-2.5 text-sm font-semibold text-[#DD101A] border-b border-[#E6E7E8]">Belum ada data jam {missing.map((r) => r.gmt).join(', ')} UTC.</p>
            )}
            <div className="overflow-x-auto rounded-b-2xl" tabIndex={0} role="region" aria-label="Tabel ME.45, bisa digeser ke samping">
              <table className="text-[13px] text-[#182168] border-collapse">
                <thead>
                  <tr className="bg-[#F5F7FA] font-display text-xs">
                    <th scope="col" className="sticky left-0 z-10 bg-[#F5F7FA] px-3 py-2 text-left font-semibold border-b border-r border-[#E6E7E8]">GMT</th>
                    {columns.map((c) => (
                      <th key={c.key} scope="col" title={c.extra ? 'Ada di Peraturan BMKG 10/2026, tidak ada di Excel stasiun' : undefined} className={`px-2 py-2 font-semibold whitespace-nowrap border-b border-[#E6E7E8] ${c.extra ? 'bg-[#4D99D3]/15 text-[#1A499A]' : ''}`}>{c.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.gmt} className="border-b border-[#E6E7E8] last:border-b-0">
                      <th scope="row" className={`sticky left-0 z-10 px-3 py-1.5 text-left font-mono font-bold border-r border-[#E6E7E8] ${notes[r.gmt] ? 'bg-[#FFF3D0]' : 'bg-white'}`}>{r.gmt}</th>
                      {r.status === 'ok' ? columns.map((c) => (
                        <td key={c.key} className={`px-2 py-1.5 text-center font-mono ${c.extra ? 'bg-[#4D99D3]/5' : ''}`}>{r.cells[c.key] ?? ''}</td>
                      )) : (
                        <td colSpan={columns.length} className={`px-2 py-1.5 ${r.status === 'missing' ? 'text-[#DD101A] font-semibold' : 'text-slate-600'}`}>{r.status === 'missing' ? 'Belum ada data' : 'Belum waktunya'}</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </FormCard>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            <FormCard title={noted.length ? `Perlu dicek (${noted.length} jam)` : 'Tidak ada yang perlu dicek'} icon={AlertTriangle} tone={noted.length ? 'warning' : 'success'} padding={noted.length ? 'px-5 py-3' : 'hidden'}>
              <ul className="space-y-2 text-sm text-slate-700">
                {noted.map((r) => <li key={r.gmt}><span className="font-mono font-bold text-[#182168]">{r.gmt}</span> {r.notes.join(' ')}</li>)}
              </ul>
            </FormCard>
            <FormCard title="Sandi synop asal" icon={ScrollText} padding="px-5 py-3">
              <pre className="max-h-80 overflow-auto font-mono text-xs leading-relaxed text-slate-700 whitespace-pre-wrap break-words">{data.rows.filter((r) => r.sandi).map((r) => r.sandi).join('\n\n')}</pre>
            </FormCard>
          </div>
          <p className="text-xs text-slate-600">Kolom biru ada di Peraturan BMKG No. 10/2026 tetapi tidak ada di Excel ME45 stasiun. Kolom itu tidak ikut disalin; di berkas Excel ada di lembar kedua.</p>
        </>
      )}
    </div>
  );
}
