import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Download, ListChecks, Pencil, Trash2 } from 'lucide-react';
import api from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { checkReport } from '@/utils/metReportParser';
import { saveBlob } from '@/utils/metReportStore';
import { Badge, Button, Field, FormCard, SegmentedTabs, fieldClass } from '@/components/form';

const MAX_PDF = 200; // sama dengan server
const WA = { success: ['success', 'Terkirim'], error: ['danger', 'Gagal'], unknown: ['warning', 'Belum pasti'] };
const todayUtc = () => new Date().toISOString().slice(0, 10);

/** Daftar Met Report tersimpan per tanggal UTC, dan unduhan PDF gabungan (2 laporan per halaman). */
export default function SavedMetReports({ onEdit }) {
  const { showToast } = useToast();
  const { user } = useAuth();
  const [range, setRange] = useState(() => ({ from: todayUtc(), to: todayUtc() }));
  const [observer, setObserver] = useState('');
  const [data, setData] = useState({ loading: true, ready: true, items: [], error: '' });
  const [excluded, setExcluded] = useState(() => new Set());
  const [ttdMode, setTtdMode] = useState('teks');
  const [downloading, setDownloading] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    if (!range.from || !range.to) return undefined;
    api.getSavedMetReports(range)
      .then((res) => { if (alive) { setData({ loading: false, ready: res.ready, items: res.items, error: '' }); setExcluded(new Set()); } })
      .catch((err) => alive && setData({ loading: false, ready: true, items: [], error: err.message || 'Gagal memuat Met Report.' }));
    return () => { alive = false; };
  }, [range, tick]);

  const observers = useMemo(() => [...new Set(data.items.map((i) => i.observer?.name).filter(Boolean))].sort(), [data.items]);
  const activeObserver = observers.includes(observer) ? observer : '';
  const rows = useMemo(() => data.items
    .filter((i) => !activeObserver || i.observer?.name === activeObserver)
    .map((i) => ({ ...i, issues: [...checkReport(i.fields), ...(i.observer ? [] : ['Observer belum dipilih.'])] })), [data.items, activeObserver]);
  const picked = rows.filter((r) => !excluded.has(r.id));
  const allPicked = rows.length > 0 && picked.length === rows.length;
  const admin = (user?.roles || [user?.role]).some((r) => r === 'admin' || r === 'superadmin');

  const toggle = (id) => setExcluded((prev) => {
    const next = new Set(prev);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  const download = async () => {
    const wrong = picked.filter((r) => r.issues.length).length;
    if (wrong && !window.confirm(`${wrong} laporan masih perlu dicek (ditandai kuning). Tetap unduh PDF?`)) return;
    setDownloading(true);
    try {
      const { blob, fileName } = await api.downloadSavedMetReportPdf({ ids: picked.map((r) => r.id), useTtd: ttdMode === 'gambar' });
      saveBlob(blob, fileName);
      showToast(`${fileName} diunduh.`, 'success');
    } catch (err) {
      showToast(err.message || 'Gagal membuat PDF.', 'error');
    } finally {
      setDownloading(false);
    }
  };

  const remove = async (r) => {
    if (!window.confirm(`Hapus ${r.fields.jenis} ${r.fields.icao} ${r.fields.tanggal} ${r.fields.jam} UTC? Data tidak bisa dikembalikan.`)) return;
    try {
      await api.deleteMetReport(r.id);
      showToast('Laporan dihapus.', 'success');
      setTick((n) => n + 1);
    } catch (err) {
      showToast(err.message || 'Gagal menghapus laporan.', 'error');
    }
  };

  return (
    <FormCard
      title="Laporan tersimpan"
      subtitle={data.loading ? 'Memuat…' : `${rows.length} laporan · ${picked.length} dipilih`}
      icon={ListChecks}
      padding="p-0"
    >
      <div className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-3">
        <Field label="Mulai (UTC)" htmlFor="ms-from"><input id="ms-from" type="date" className={fieldClass()} value={range.from} onChange={(e) => setRange((r) => ({ from: e.target.value, to: r.to < e.target.value ? e.target.value : r.to }))} /></Field>
        <Field label="Selesai (UTC)" htmlFor="ms-to"><input id="ms-to" type="date" min={range.from} className={fieldClass()} value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} /></Field>
        <Field label="Observer" htmlFor="ms-observer">
          <select id="ms-observer" className={fieldClass()} value={activeObserver} onChange={(e) => setObserver(e.target.value)}>
            <option value="">Semua observer</option>
            {observers.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </Field>
        <Field label="Tanda tangan"><SegmentedTabs items={[{ id: 'teks', label: 'Tulisan "ttd"' }, { id: 'gambar', label: 'Gambar TTD' }]} value={ttdMode} onChange={setTtdMode} /></Field>
        <Button icon={Download} onClick={download} loading={downloading} disabled={!picked.length || picked.length > MAX_PDF}>Unduh PDF gabungan</Button>
        {picked.length > MAX_PDF && <p className="text-[13px] text-amber-700">Maksimal {MAX_PDF} laporan per PDF.</p>}
      </div>

      {data.error && <p role="alert" className="px-5 py-4 text-sm font-semibold text-red-700">{data.error}</p>}
      {!data.ready && <p role="alert" className="px-5 py-4 text-sm text-amber-700">Penyimpanan Met Report belum aktif: migration 041 belum dijalankan.</p>}
      {!data.loading && data.ready && !data.error && !rows.length && (
        <p className="px-5 py-4 text-sm text-slate-600">Belum ada laporan pada tanggal ini. Laporan tersimpan saat disalin, dikirim ke WA, atau disimpan di Met Report Teks.</p>
      )}
      {rows.length > 0 && (
        <div className="max-h-[65vh] overflow-auto rounded-b-2xl" tabIndex={0} role="region" aria-label="Daftar Met Report tersimpan">
          <table className="w-full border-collapse text-[13px] text-ink">
            <thead className="sticky top-0 z-10 bg-sunken text-left font-display text-xs">
              <tr>
                <th scope="col" className="py-2 pl-5 pr-2"><input type="checkbox" aria-label="Pilih semua" checked={allPicked} onChange={() => setExcluded(allPicked ? new Set(rows.map((r) => r.id)) : new Set())} /></th>
                <th scope="col" className="px-2 py-2">Jam UTC</th>
                <th scope="col" className="px-2 py-2">Jenis</th>
                <th scope="col" className="px-2 py-2">Isi</th>
                <th scope="col" className="px-2 py-2">Observer</th>
                <th scope="col" className="px-2 py-2">WA</th>
                <th scope="col" className="py-2 pl-2 pr-5"><span className="sr-only">Aksi</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const f = r.fields;
                const wa = WA[r.waStatus];
                const name = `${f.jenis} ${f.tanggal} ${f.jam}`;
                return (
                  <tr key={r.id} className={`border-t border-line align-top ${excluded.has(r.id) ? 'opacity-60' : ''}`}>
                    <td className="py-2 pl-5 pr-2"><input type="checkbox" aria-label={`Masukkan ${name}`} checked={!excluded.has(r.id)} onChange={() => toggle(r.id)} /></td>
                    <td className="whitespace-nowrap px-2 py-2"><span className="font-mono font-semibold">{f.jam}</span><span className="block text-xs text-slate-500">{f.tanggal}</span></td>
                    <td className="whitespace-nowrap px-2 py-2">{f.jenis}{f.cor && ' COR'}<span className="block text-xs text-slate-500">{f.icao}</span></td>
                    <td className="min-w-[260px] px-2 py-2 font-mono text-xs leading-relaxed">
                      {[f.wind, f.vis, f.weather, f.cloud, `${f.t}/${f.dp}`, `QNH ${f.qnh}`, `QFE ${f.qfe}`, f.trend].filter(Boolean).join(' · ')}
                      {r.issues.map((t) => <span key={t} className="mt-1 flex gap-1.5 font-sans text-[12.5px] text-amber-700"><AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />{t}</span>)}
                    </td>
                    <td className="px-2 py-2">{r.observer?.name || '–'}</td>
                    <td className="px-2 py-2">{wa ? <Badge tone={wa[0]}>{wa[1]}</Badge> : '–'}</td>
                    <td className="whitespace-nowrap py-1.5 pl-2 pr-5 text-right">
                      <Button variant="ghost" size="sm" icon={Pencil} aria-label={`Ubah ${name}`} title="Ubah" onClick={() => onEdit(r)} />
                      {(admin || [r.observer?.id, r.createdById].includes(user?.id)) && <Button variant="ghost" size="sm" icon={Trash2} aria-label={`Hapus ${name}`} title="Hapus" onClick={() => remove(r)} />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </FormCard>
  );
}
