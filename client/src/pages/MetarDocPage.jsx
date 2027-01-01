import React, { useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { FileText, ListChecks, Download, AlertTriangle } from 'lucide-react';
import api from '@/api/client';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { resolveDefaultForecasterName } from '@/utils/forecasterDefault';
import { FormCard, Field, Button, Badge, SegmentedTabs, fieldClass } from '@/components/form';

const SLOT = 30 * 60000;
const inputUtc = (ms) => new Date(ms).toISOString().slice(0, 16);
const dateHour = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)} ${iso.slice(11, 13)}.${iso.slice(14, 16)}`;
const hourMin = (iso) => `${iso.slice(11, 13)}.${iso.slice(14, 16)}`;

/** Bawaan: awal hari UTC sampai slot METAR terakhir. */
function defaultRange() {
  const now = Date.now();
  return { start: `${new Date(now).toISOString().slice(0, 10)}T00:00`, end: inputUtc(Math.floor(now / SLOT) * SLOT) };
}

/** embedded: tampil di modal Tools dashboard (judul sudah ada di kepala modal). */
export default function MetarDocPage({ embedded = false }) {
  const { showToast } = useToast();
  const { forecasters } = useApp();
  const { user } = useAuth();
  const location = useLocation();
  // Dari dashboard Observer: rentang jam dinas lewat state navigasi.
  const [range, setRange] = useState(() => (!embedded && location.state?.metarDoc) || defaultRange());
  const [observerPick, setObserverPick] = useState(null); // null = akun yang login
  const [via, setVia] = useState('BMKGSATU');
  const [paraf, setParaf] = useState('ttd');
  const [data, setData] = useState(null); // hasil + request pembuatnya
  const [excluded, setExcluded] = useState(() => new Set());
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');

  const defaultName = resolveDefaultForecasterName(user, forecasters);
  const observerId = observerPick ?? (forecasters.find((f) => f.name === defaultName)?.id ?? '');
  const request = { ...range, observerId };
  const changed = data && ['start', 'end', 'observerId'].some((k) => data.request[k] !== request[k]);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getMetarDocList(request);
      setData({ ...res, request });
      setExcluded(new Set());
      if (res.added) showToast(`${res.added} METAR/SPECI ditambahkan ke Data METAR.`, 'success');
    } catch (err) {
      setData(null);
      setError(err.message || 'Gagal memuat METAR.');
    } finally {
      setLoading(false);
    }
  };

  const { usable, others, picked, unassigned } = useMemo(() => {
    const rows = data?.rows || [];
    const mine = rows.filter((r) => r.owner !== 'other');
    const chosen = mine.filter((r) => !excluded.has(r.id));
    return { usable: mine, others: rows.length - mine.length, picked: chosen, unassigned: chosen.filter((r) => r.owner === 'none').length };
  }, [data, excluded]);
  const numbers = new Map(picked.map((r, i) => [r.id, i + 1]));

  const toggle = (id) => setExcluded((prev) => {
    const next = new Set(prev);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  const download = async () => {
    if (unassigned && !window.confirm(`${unassigned} METAR/SPECI belum punya observer dan akan di-assign ke ${data.observer.name}. Setelah itu hanya admin yang bisa menggantinya.\n\nLanjutkan?`)) return;
    setDownloading(true);
    try {
      const { blob, fileName } = await api.downloadMetarDocPdf({ ...data.request, ids: picked.map((r) => r.id), via, useTtd: paraf === 'ttd' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      const done = new Set(picked.map((r) => r.id));
      setData((d) => ({ ...d, rows: d.rows.map((r) => (done.has(r.id) ? { ...r, owner: 'self', observer: d.observer.name } : r)) }));
      showToast(`${fileName} diunduh.${unassigned ? ` ${unassigned} METAR di-assign.` : ''}`, 'success');
    } catch (err) {
      showToast(err.message || 'Gagal membuat PDF.', 'error');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="max-w-[1600px] mx-auto p-4 md:px-6 md:py-4 space-y-4">
      <section className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm px-4 py-3">
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); load(); }}>
          {!embedded && <span className="hidden sm:flex w-11 h-11 rounded-xl bg-[#2A9DD8]/15 text-[#1A499A] items-center justify-center shrink-0"><FileText size={22} /></span>}
          <Field label="Mulai (UTC)" htmlFor="mdoc-start"><input id="mdoc-start" type="datetime-local" required className={fieldClass()} value={range.start} onChange={(e) => setRange((r) => ({ ...r, start: e.target.value }))} /></Field>
          <Field label="Selesai (UTC)" htmlFor="mdoc-end"><input id="mdoc-end" type="datetime-local" required min={range.start} className={fieldClass()} value={range.end} onChange={(e) => setRange((r) => ({ ...r, end: e.target.value }))} /></Field>
          <Field label="Observer" htmlFor="mdoc-observer">
            <select id="mdoc-observer" required className={fieldClass()} value={observerId} onChange={(e) => setObserverPick(e.target.value ? Number(e.target.value) : '')}>
              <option value="">Pilih observer</option>
              {forecasters.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </Field>
          <Button type="submit" variant={data && !changed ? 'secondary' : 'primary'} icon={ListChecks} loading={loading}>Tampilkan METAR</Button>
        </form>
      </section>

      {error && <p role="alert" className="rounded-xl border border-[#DD101A]/30 bg-[#DD101A]/5 px-4 py-3 text-sm font-semibold text-[#DD101A]">{error}</p>}
      {loading && <p className="text-sm text-slate-600" aria-live="polite">Memeriksa Data METAR dan n8n…</p>}

      {data && !loading && (
        <FormCard
          title={`${picked.length} METAR/SPECI untuk dokumen`}
          subtitle={`${data.observer.name}${unassigned ? ` · ${unassigned} akan di-assign saat unduh` : ''}`}
          icon={ListChecks}
          padding="p-0"
        >
          {(data.warning || others > 0 || data.missing.length > 0) && (
            <ul className="space-y-1.5 px-5 py-3 border-b border-[#E6E7E8] text-sm text-[#7a5a00]" role="status">
              {[
                data.warning,
                others > 0 && `${others} METAR/SPECI milik observer lain tidak dimasukkan.`,
                data.missing.length > 0 && `Belum ada METAR ${data.missing.length} jam pengamatan: ${data.missing.slice(0, 8).map(dateHour).join(', ')}${data.missing.length > 8 ? ', …' : ''} UTC.`,
              ].filter(Boolean).map((t) => <li key={t} className="flex gap-2"><AlertTriangle size={16} className="shrink-0 mt-0.5" aria-hidden="true" /><span>{t}</span></li>)}
            </ul>
          )}
          {usable.length > 0 ? (
            <>
              <div className="flex flex-wrap items-end gap-3 px-5 py-3 border-b border-[#E6E7E8]">
                <Field label="Kirim via" htmlFor="mdoc-via"><input id="mdoc-via" maxLength={30} className={fieldClass()} value={via} onChange={(e) => setVia(e.target.value)} /></Field>
                <Field label="Paraf"><SegmentedTabs items={[{ id: 'ttd', label: 'Gambar TTD' }, { id: 'kosong', label: 'Kosong' }]} value={paraf} onChange={setParaf} /></Field>
                <Button icon={Download} onClick={download} loading={downloading} disabled={!picked.length || changed}>Unduh PDF</Button>
                {changed && <p className="text-[13px] text-slate-600">Isian berubah. Tampilkan METAR lagi sebelum mengunduh.</p>}
                {paraf === 'ttd' && !data.observer.hasTtd && <p className="text-[13px] text-[#7a5a00]">TTD akun ini belum diunggah, jadi kolom paraf kosong.</p>}
              </div>
              <div className="max-h-[60vh] overflow-auto rounded-b-2xl" tabIndex={0} role="region" aria-label="Daftar METAR dan SPECI">
                <table className="w-full text-[13px] text-[#182168] border-collapse">
                  <thead className="sticky top-0 bg-[#F5F7FA] font-display text-xs text-left">
                    <tr>
                      <th scope="col" className="pl-5 pr-2 py-2"><input type="checkbox" aria-label="Pilih semua" checked={picked.length === usable.length} onChange={() => setExcluded(picked.length === usable.length ? new Set(usable.map((r) => r.id)) : new Set())} /></th>
                      <th scope="col" className="px-2 py-2">No</th>
                      <th scope="col" className="px-2 py-2">Jam UTC</th>
                      <th scope="col" className="px-2 py-2">Sandi</th>
                      <th scope="col" className="px-2 py-2 whitespace-nowrap">Diterima</th>
                      <th scope="col" className="pl-2 pr-5 py-2">Observer</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usable.map((r) => (
                      <tr key={r.id} className={`border-t border-[#E6E7E8] align-top ${excluded.has(r.id) ? 'opacity-60' : ''}`}>
                        <td className="pl-5 pr-2 py-2"><input type="checkbox" aria-label={`Masukkan ${r.type} ${dateHour(r.slotIso)}`} checked={!excluded.has(r.id)} onChange={() => toggle(r.id)} /></td>
                        <td className="px-2 py-2">{numbers.get(r.id) ?? '–'}</td>
                        <td className="px-2 py-2 whitespace-nowrap">{dateHour(r.slotIso)}</td>
                        <td className="px-2 py-2 min-w-[260px] font-mono text-xs leading-relaxed break-words">{r.sandi}</td>
                        <td className="px-2 py-2 whitespace-nowrap">{r.receivedIso ? hourMin(r.receivedIso) : '–'}</td>
                        <td className="pl-2 pr-5 py-2">{r.owner === 'self' ? <Badge tone="success">Sudah</Badge> : <Badge tone="warning">Belum</Badge>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p className="px-5 py-4 text-sm text-slate-600">Tidak ada METAR/SPECI yang bisa dimasukkan untuk rentang ini.</p>
          )}
        </FormCard>
      )}
    </div>
  );
}
