import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import api from '@/api/client';
import { FormCard, Button, SegmentedTabs, fieldClass } from '@/components/form';
import { useDashboardMode } from '@/context/DashboardModeContext';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const num = (v, unit = '') => (v == null ? '-' : `${Number(v).toFixed(1)}${unit}`);

function Stat({ label, value, note }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-ink-soft">{label}</p>
      <p className="font-mono text-2xl font-semibold tabular-nums text-ink">{value}</p>
      {note && <p className="text-xs text-ink-soft">{note}</p>}
    </div>
  );
}

/** Skor 12 bulan; sumbu 0–100. values: number|null per bulan. */
function Trend({ values, unit, active }) {
  if (!values.some((v) => v != null)) return null;
  return (
    <div className="mt-5">
      <p className="text-xs text-ink-soft">Tren tahun ini (0–100)</p>
      <ul className="mt-2 flex h-36 items-stretch gap-1 sm:gap-2">
        {values.map((v, i) => (
          <li key={MONTHS[i]} title={v == null ? `${MONTHS[i]}: belum ada data` : `${MONTHS[i]}: ${num(v, unit)}`} className="flex min-w-0 flex-1 flex-col justify-end text-center">
            <span className="font-mono text-xs text-ink">{v == null ? '' : Math.round(v)}</span>
            <span className={`block rounded-t-sm ${i === active ? 'bg-[#1A499A]' : 'bg-[#4D99D3]/50'}`} style={{ height: `${(v || 0) * 0.6}%` }} />
            <span className={`border-t border-line pt-1 text-xs ${i === active ? 'font-semibold text-ink' : 'text-ink-soft'}`}><span className="sm:hidden">{MONTHS[i][0]}</span><span className="hidden sm:inline">{MONTHS[i]}</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Performa akun sendiri per bulan: METAR + Met Report, atau TAF. */
export default function PerformanceTab({ user, name }) {
  const navigate = useNavigate();
  const { isObserver } = useDashboardMode();
  const [kind, setKind] = useState(isObserver ? 'metar' : 'taf');
  const [ym, setYm] = useState(() => new Date().toISOString().slice(0, 7));
  const [state, setState] = useState({ key: '', data: null, error: '' });
  const key = `${kind}_${ym}`;

  useEffect(() => {
    let alive = true;
    const [year, month] = ym.split('-').map(Number);
    const last = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    const job = kind === 'metar'
      ? Promise.all([api.getMetarQuality({ year, month: ym, observer: name }), api.getSavedMetReports({ from: `${ym}-01`, to: last }).catch(() => null)])
        .then(([q, r]) => ({
          row: q.summary.find((s) => same(s.name, name)),
          trend: q.trend.map((t) => t.score),
          reports: r?.ready ? r.items.filter((i) => i.observer?.id === user.id) : null,
        }))
      : api.getTafPerformance({ year, month: ym, forecaster: name }).then((r) => ({
        row: r.forecasterSummary.find((s) => same(s.forecaster, name)),
        quality: r.qualitySummary.find((s) => same(s.forecaster, name)),
        trend: r.monthlyTrend.map((t) => t.rataTotal),
      }));
    job.then((data) => alive && setState({ key, data, error: '' }))
      .catch((err) => alive && setState({ key, data: null, error: err.message || 'Gagal memuat performa.' }));
    return () => { alive = false; };
  }, [key, kind, ym, name, user.id]);

  const { data, error } = state.key === key ? state : { data: null, error: '' };
  const active = Number(ym.slice(5)) - 1;

  return (
    <FormCard
      title={kind === 'metar' ? 'METAR dan Met Report saya' : 'TAF saya'}
      actions={(
        <>
          <SegmentedTabs size="sm" value={kind} onChange={setKind} items={[{ id: 'metar', label: 'METAR' }, { id: 'taf', label: 'TAF' }]} />
          <input type="month" aria-label="Bulan" className={fieldClass({ size: 'sm', className: '!w-auto' })} value={ym} max={new Date().toISOString().slice(0, 7)} onChange={(e) => e.target.value && setYm(e.target.value)} />
          <Button size="sm" variant="ghost" iconRight={ArrowRight} onClick={() => navigate('/performa')}>Performa stasiun</Button>
        </>
      )}
    >
      {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : !data ? <div className="h-40 animate-pulse rounded-xl bg-sunken" aria-label="Memuat performa" /> : kind === 'metar' ? (
        <>
          <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
            <Stat label="Skor penulisan sandi" value={num(data.row?.score)} note="dari 100" />
            <Stat label="METAR/SPECI" value={data.row?.count ?? 0} note={data.row ? `${data.row.cleanCount} tanpa temuan` : undefined} />
            <Stat label="Temuan" value={data.row ? data.row.errors + data.row.warnings : '-'} note={data.row ? `${data.row.errors} galat, ${data.row.warnings} peringatan` : undefined} />
            <Stat label="Met Report" value={data.reports ? data.reports.length : '-'} note={data.reports ? `${data.reports.filter((r) => r.waStatus === 'success').length} terkirim ke WA` : 'Belum tersedia'} />
          </div>
          {data.row?.topIssue && <p className="mt-4 text-sm text-ink">Temuan tersering: {data.row.topIssue.label} ({data.row.topIssue.count} laporan).</p>}
          {!data.row && (
            <div className="mt-5 rounded-xl border border-line bg-sunken p-4 text-sm text-ink">
              <p>Belum ada METAR atas nama Anda bulan ini. Skor muncul setelah METAR di-assign ke Anda, yang terjadi saat Anda mengunduh Metar Document di akhir dinas.</p>
              <Button className="mt-3" size="sm" variant="secondary" onClick={() => navigate('/metar-doc')}>Buka Metar Document</Button>
            </div>
          )}
          <Trend values={data.trend} unit="" active={active} />
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
            <Stat label="Akurasi terhadap METAR" value={num(data.row?.akurasiTaf, '%')} />
            <Stat label="TAF terverifikasi" value={data.row?.tafCount ?? 0} />
            <Stat label="Akurasi cuaca" value={num(data.row?.wx, '%')} />
            <Stat label="Skor penulisan sandi" value={num(data.quality?.score)} note={data.quality ? `${data.quality.errors} galat, ${data.quality.warnings} peringatan` : undefined} />
          </div>
          {data.quality?.topIssue && <p className="mt-4 text-sm text-ink">Temuan tersering: {data.quality.topIssue.label} ({data.quality.topIssue.count} TAF).</p>}
          {!data.row && !data.quality && <p className="mt-5 rounded-xl border border-line bg-sunken p-4 text-sm text-ink">Belum ada TAF atas nama Anda bulan ini.</p>}
          <Trend values={data.trend} unit="%" active={active} />
        </>
      )}
    </FormCard>
  );
}
