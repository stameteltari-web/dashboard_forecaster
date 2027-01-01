import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Copy, FilePlus2, Pencil, SpellCheck } from 'lucide-react';
import api from '@/api/client';
import { FormCard, Badge, Button, SegmentedTabs } from '@/components/form';
import { useToast } from '@/context/ToastContext';
import { useDataChange } from '@/hooks/useRealtime';
import { copyText } from '@/utils/copyText';

const COLS = '@4xl:grid-cols-[4rem_minmax(0,1fr)_7.5rem_8rem_9rem_12rem]';
const FIRST_ROWS = 12;
const FILTERS = [
  { id: 'semua', label: 'Semua', match: () => true },
  { id: 'tindakan', label: 'Perlu tindakan', match: (r) => r.needsAction },
  { id: 'saya', label: 'Milik saya', match: (r) => r.mine },
];
const WA = {
  success: { tone: 'success', label: 'Terkirim ke WA' },
  error: { tone: 'danger', label: 'Gagal kirim WA' },
};
const todayUtc = () => new Date().toISOString().slice(0, 10);
const shiftDate = (date, n) => new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
const longDate = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function Quality({ q }) {
  if (!q) return null;
  if (q.errors) return <Badge tone="danger">{q.errors} galat</Badge>;
  if (q.warnings) return <Badge tone="warning">{q.warnings} peringatan</Badge>;
  return <Badge tone="success">Bersih</Badge>;
}

function MetReportCell({ row, ready }) {
  if (!ready) return null;
  if (row.metReport) {
    const wa = WA[row.metReport.waStatus] || { tone: 'warning', label: 'Belum ke WA' };
    return <Badge tone={wa.tone}>{wa.label}</Badge>;
  }
  return row.metReportDue ? <Badge tone="warning">Belum dibuat</Badge> : <span className="text-xs text-ink-soft">-</span>;
}

function LogRow({ row, date, ready }) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { metar, metReport } = row;
  const copy = async () => {
    const ok = await copyText(metar.sandi);
    showToast(ok ? 'Sandi disalin' : 'Gagal menyalin sandi', ok ? 'success' : 'error');
  };
  const make = () => navigate('/met-report-teks', {
    state: { metTarget: { at: row.at, jenis: row.type === 'SPECI' ? 'SPECIAL REPORT' : 'MET REPORT', sandi: metar?.sandi } },
  });
  return (
    <li className={`grid items-center gap-x-4 gap-y-2 border-t border-line px-5 py-3 ${COLS}`}>
      <p className="flex items-baseline gap-2 @4xl:block">
        <span className="font-mono text-sm font-semibold text-ink">{row.jam}</span>
        <span className="text-xs text-ink-soft @4xl:block">{row.type}</span>
      </p>
      <div className="min-w-0">
        {metar ? <p className="break-words font-mono text-sm text-ink">{metar.sandi}</p> : <p className="text-sm text-amber-700">{row.type} belum ada di Data METAR</p>}
        {metar?.quality?.issue && <p className={`mt-0.5 text-xs ${metar.quality.errors ? 'text-red-700' : 'text-amber-700'}`}>{metar.quality.issue}</p>}
      </div>
      <div><Quality q={metar?.quality} /></div>
      <p className="text-sm text-ink">{metar ? metar.observer || <span className="text-ink-soft">Belum ada observer</span> : ''}</p>
      <div><span className="mr-2 text-xs text-ink-soft @4xl:hidden">Met Report</span><MetReportCell row={row} ready={ready} /></div>
      <div className="flex gap-1 @4xl:justify-end">
        {metar && <Button variant="ghost" size="sm" icon={SpellCheck} onClick={() => navigate('/metar-validator', { state: { sandi: metar.sandi, refDate: date } })}>Cek</Button>}
        {metar && <Button variant="ghost" size="sm" icon={Copy} title="Salin sandi" aria-label="Salin sandi" onClick={copy} />}
        {metReport
          ? <Button variant="ghost" size="sm" icon={Pencil} title="Ubah Met Report" onClick={() => navigate('/met-report', { state: { savedReport: metReport } })}>Ubah</Button>
          : ready && (row.metReportDue || metar) && <Button variant="ghost" size="sm" icon={FilePlus2} title="Buat Met Report" onClick={make}>Buat</Button>}
      </div>
    </li>
  );
}

/** Semua laporan satu tanggal UTC: METAR/SPECI beserta Met Report pada jam yang sama. */
export default function ReportLog() {
  const [date, setDate] = useState(todayUtc);
  const [filter, setFilter] = useState('semua');
  const [all, setAll] = useState(false);
  const [data, setData] = useState({ date: '', items: [], metReportReady: true });
  const [error, setError] = useState('');
  const reqId = useRef(0);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    try {
      const res = await api.getObserverLog(date);
      if (id === reqId.current) { setData(res); setError(''); }
    } catch (err) {
      if (id === reqId.current) setError(err.message || 'Gagal memuat log laporan.');
    }
  }, [date]);
  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);
  useDataChange(['metar'], load, { includeOwn: true });

  const loading = data.date !== date && !error;
  const rows = data.date === date ? data.items.filter(FILTERS.find((f) => f.id === filter).match) : [];
  const shown = all ? rows : rows.slice(0, FIRST_ROWS);
  const go = (n) => { setDate(shiftDate(date, n)); setAll(false); };

  return (
    <FormCard
      title="Log laporan"
      subtitle={`${longDate(date)} (UTC)`}
      padding=""
      bodyClassName="@container"
      actions={(
        <>
          <Button variant="secondary" size="sm" icon={ChevronLeft} aria-label="Hari sebelumnya" onClick={() => go(-1)} />
          <Button variant="secondary" size="sm" icon={ChevronRight} aria-label="Hari berikutnya" disabled={date >= todayUtc()} onClick={() => go(1)} />
          <SegmentedTabs size="sm" value={filter} onChange={(f) => { setFilter(f); setAll(false); }} items={FILTERS.map(({ id, label }) => ({ id, label }))} />
        </>
      )}
    >
      {error && <p role="alert" className="px-5 py-3 text-sm text-red-700">{error}</p>}
      <div className={`hidden gap-x-4 bg-sunken px-5 py-2 font-display text-xs font-semibold text-ink-soft @4xl:grid ${COLS}`} aria-hidden="true">
        <span>Jam</span><span>Sandi</span><span>Validasi</span><span>Observer</span><span>Met Report</span><span className="text-right">Tindakan</span>
      </div>
      <ul>{shown.map((row) => <LogRow key={row.key} row={row} date={date} ready={data.metReportReady} />)}</ul>
      {!rows.length && !error && (
        <p className="border-t border-line px-5 py-6 text-sm text-ink-soft">
          {loading ? 'Memuat log laporan…' : filter === 'tindakan' ? 'Tidak ada yang perlu ditindak.' : filter === 'saya' ? 'Belum ada laporan atas nama Anda pada tanggal ini.' : 'Belum ada laporan pada tanggal ini.'}
        </p>
      )}
      {rows.length > shown.length && (
        <div className="border-t border-line p-3 text-center"><Button variant="ghost" size="sm" onClick={() => setAll(true)}>Tampilkan semua ({rows.length})</Button></div>
      )}
    </FormCard>
  );
}
