import React, { useEffect, useState } from 'react';
import api from '@/api/client';
import { FormCard, Button } from '@/components/form';
import ShiftChip from '@/components/jadwal/ShiftChip';
import { useMySchedule } from '@/hooks/useMySchedule';
import { useSopToday } from '@/hooks/useSopToday';
import { useMySwaps, useSwapInbox } from '@/hooks/useSwapInbox';
import { MONTH_NAMES, entryLabel, isPublished, longDate, monthOf, shiftHours, witaToday } from '@/utils/schedule';

function Tile({ title, action, onAction, children }) {
  return (
    <section className="flex flex-col rounded-2xl border border-line bg-surface p-4 shadow-sm">
      <h3 className="font-display text-xs font-semibold text-ink-soft">{title}</h3>
      <div className="mt-2 grow">{children}</div>
      <button type="button" onClick={onAction} className="mt-3 self-start text-sm font-semibold text-accent hover:underline">{action}</button>
    </section>
  );
}
const Big = ({ children }) => <p className="font-display text-lg font-semibold leading-snug text-ink">{children}</p>;
const Small = ({ children }) => <p className="mt-0.5 text-sm text-ink-soft">{children}</p>;

/** Rekan yang berdinas pada satu tanggal, dikelompokkan per shift. */
function Colleagues({ title, date, data, ownLabel }) {
  const groups = new Map();
  for (const p of data.peers) {
    const e = data.peerEntries.find((x) => x.user_id === p.id && x.duty_date === date);
    if (!e || !data.shiftCodes.find((c) => c.code === e.shift_code)?.counts_as_workday) continue;
    const code = entryLabel(e);
    groups.set(code, [...(groups.get(code) || []), p.display_name || p.username]);
  }
  return (
    <div>
      <h4 className="font-display text-sm font-semibold text-ink">{title}</h4>
      <p className="text-xs text-ink-soft">{longDate(date)}{ownLabel && `, Anda ${ownLabel}`}</p>
      {groups.size ? (
        <ul className="mt-2 space-y-1.5">
          {[...groups].sort(([a], [b]) => a.localeCompare(b)).map(([code, names]) => (
            <li key={code} className="flex items-start gap-3 text-sm text-ink"><ShiftChip code={code} codes={data.shiftCodes} className="min-w-12 shrink-0" /><span>{names.join(', ')}</span></li>
          ))}
        </ul>
      ) : <p className="mt-2 text-sm text-ink-soft">Tidak ada rekan yang berdinas.</p>}
    </div>
  );
}

export default function SummaryTab({ user, name, onTab }) {
  const today = witaToday();
  const { year, month } = monthOf(today);
  const { data } = useMySchedule(year, month);
  const { duty, sop, shift, points, isDone, toggle, doneCount } = useSopToday();
  const { items } = useMySwaps();
  const inbox = useSwapInbox();
  const [scores, setScores] = useState(null);
  const ym = new Date().toISOString().slice(0, 7);

  useEffect(() => {
    let alive = true;
    const same = (v) => String(v || '').trim().toLowerCase() === name.trim().toLowerCase();
    Promise.all([
      api.getMetarQuality({ year: ym.slice(0, 4), month: ym, observer: name }).catch(() => null),
      api.getTafPerformance({ year: ym.slice(0, 4), month: ym, forecaster: name }).catch(() => null),
    ]).then(([metar, taf]) => alive && setScores({
      metar: metar?.summary.find((r) => same(r.name))?.score,
      taf: taf?.forecasterSummary.find((r) => same(r.forecaster))?.akurasiTaf,
    }));
    return () => { alive = false; };
  }, [name, ym]);

  const published = data && isPublished(data.schedule);
  const next = duty?.nextEntry;
  const nextData = next && published && monthOf(next.duty_date).month === month ? data : null;
  const waiting = items.filter((s) => s.requester_id === user.id && s.status.startsWith('PENDING')).length;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tile title="Dinas berikutnya" action="Lihat jadwal" onAction={() => onTab('jadwal')}>
          {next ? <><Big>{longDate(next.duty_date)}</Big><Small>{[next.shift_label || next.shift_code, shiftHours(duty.nextShift)].filter(Boolean).join(', ')}</Small></> : <Small>{duty ? 'Belum ada jadwal berikutnya yang diterbitkan.' : 'Memuat…'}</Small>}
        </Tile>
        <Tile title={MONTH_NAMES[month - 1]} action="Buka kalender" onAction={() => onTab('jadwal')}>
          {published ? <><Big>{data.mySummary.total_days} hari dinas</Big><Small>{data.mySummary.total_hours} jam</Small></> : <Small>{data ? 'Jadwal bulan ini belum diterbitkan.' : 'Memuat…'}</Small>}
        </Tile>
        <Tile title="Tukar dinas" action={inbox ? 'Jawab sekarang' : 'Ajukan tukar dinas'} onAction={() => onTab('tukar')}>
          {inbox ? <Big>{inbox} perlu jawaban Anda</Big> : <Big>Tidak ada permintaan</Big>}
          {waiting > 0 && <Small>{waiting} pengajuan Anda masih diproses</Small>}
        </Tile>
        <Tile title="Performa bulan ini" action="Lihat performa" onAction={() => onTab('performa')}>
          {scores?.metar != null && <Big>METAR {scores.metar.toFixed(1)}</Big>}
          {scores?.taf != null && <Big>Akurasi TAF {scores.taf.toFixed(1)}%</Big>}
          {scores?.metar == null && scores?.taf == null && <Small>{scores ? 'Belum ada METAR atau TAF atas nama Anda.' : 'Memuat…'}</Small>}
        </Tile>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <FormCard title="Rekan dinas">
          {!data ? <p className="text-sm text-ink-soft">Memuat…</p> : !published ? <p className="text-sm text-ink-soft">Jadwal bulan ini belum diterbitkan.</p> : (
            <div className="space-y-5">
              <Colleagues title="Hari ini" date={today} data={data} ownLabel={entryLabel(duty?.todayEntry)} />
              {nextData && <Colleagues title="Dinas Anda berikutnya" date={next.duty_date} data={nextData} ownLabel={entryLabel(next)} />}
            </div>
          )}
        </FormCard>
        <FormCard title="SOP dinas hari ini" subtitle={points.length ? `Shift ${shift}, ${doneCount} dari ${points.length} selesai` : undefined}>
          {points.length ? (
            <ul className="space-y-1">
              {points.map((task, i) => (
                <li key={i}>
                  <label className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-1.5 hover:bg-sunken">
                    <input type="checkbox" checked={isDone(i)} onChange={() => toggle(i)} className="mt-1 size-4 shrink-0 accent-[#1A499A]" />
                    <span className={`text-sm ${isDone(i) ? 'text-ink-soft line-through' : 'text-ink'}`}>{task}</span>
                  </label>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-ink-soft">{sop || duty ? 'Tidak ada SOP untuk hari ini.' : 'Memuat…'}</p>}
        </FormCard>
      </div>
      {!user.is_active_schedule && data && !data.myEntries.length && (
        <p className="text-sm text-ink-soft">Akun Anda belum masuk jadwal dinas. <Button size="sm" variant="ghost" onClick={() => onTab('jadwal')}>Buka jadwal</Button></p>
      )}
    </div>
  );
}
