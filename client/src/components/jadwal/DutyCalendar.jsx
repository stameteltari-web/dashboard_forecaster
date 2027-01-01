import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Printer } from 'lucide-react';
import api from '@/api/client';
import { FormCard, Button } from '@/components/form';
import { useMySchedule } from '@/hooks/useMySchedule';
import { MONTH_NAMES, PROTECTED_CODES, entryLabel, isPublished, longDate, monthOf, witaToday } from '@/utils/schedule';
import ShiftChip from './ShiftChip';

const DAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

/** Kalender dinas sendiri. onPick(date): tanggal dinas mendatang yang bisa ditukar. */
export default function DutyCalendar({ onPick }) {
  const today = witaToday();
  const [{ year, month }, setMonth] = useState(() => monthOf(today));
  const { data, error } = useMySchedule(year, month);
  const go = (n) => setMonth(monthOf(new Date(Date.UTC(year, month - 1 + n, 1)).toISOString().slice(0, 10)));

  const pad = (n) => String(n).padStart(2, '0');
  const lead = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7; // kolom pertama = Senin
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const entries = new Map((data?.myEntries || []).map((e) => [e.duty_date, e]));
  const used = new Set((data?.myEntries || []).flatMap((e) => [e.shift_code, e.shift_code_2]).filter(Boolean));
  const title = `${MONTH_NAMES[month - 1]} ${year}`;

  return (
    <FormCard
      title={title}
      subtitle={data && isPublished(data.schedule) ? `${data.mySummary.total_days} hari dinas, ${data.mySummary.total_hours} jam` : undefined}
      actions={(
        <>
          <Button variant="secondary" size="sm" icon={ChevronLeft} aria-label="Bulan sebelumnya" onClick={() => go(-1)} />
          <Button variant="secondary" size="sm" icon={ChevronRight} aria-label="Bulan berikutnya" onClick={() => go(1)} />
          {data && isPublished(data.schedule) && (
            <Button variant="secondary" size="sm" icon={Printer} onClick={() => window.open(api.getSchedulePdfUrl(data.schedule.id), '_blank', 'noopener')}>PDF jadwal stasiun</Button>
          )}
        </>
      )}
    >
      {error ? <p role="alert" className="text-sm text-red-700">{error}</p>
        : !data ? <div className="h-72 animate-pulse rounded-xl bg-sunken" aria-label="Memuat jadwal" />
          : !isPublished(data.schedule) ? <p className="py-10 text-center text-sm text-ink-soft">Jadwal {title} belum diterbitkan.</p>
            : (
              <>
                <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                  {DAYS.map((d) => <div key={d} className="pb-1 text-center text-xs font-semibold text-ink-soft">{d}</div>)}
                  {Array.from({ length: lead }, (_, i) => <div key={`x${i}`} />)}
                  {Array.from({ length: count }, (_, i) => {
                    const date = `${year}-${pad(month)}-${pad(i + 1)}`;
                    const entry = entries.get(date);
                    const canSwap = data.schedule.status === 'PUBLISHED' && date >= today && entry && !PROTECTED_CODES.has(entry.shift_code);
                    const Cell = canSwap ? 'button' : 'div';
                    return (
                      <Cell
                        key={date}
                        {...(canSwap ? { type: 'button', onClick: () => onPick(date), title: `Ajukan tukar dinas ${longDate(date)}` } : {})}
                        className={`flex min-h-16 flex-col items-stretch justify-between rounded-lg border p-1 text-left sm:p-1.5 ${date === today ? 'border-2 border-[#1A499A]' : 'border-line'} ${canSwap ? 'hover:bg-sunken' : date < today ? 'opacity-60' : ''}`}
                      >
                        <span className={`text-xs ${(lead + i) % 7 > 4 ? 'font-semibold text-red-700' : 'text-ink-soft'}`}>{i + 1}{date === today && <span className="sr-only"> (hari ini)</span>}</span>
                        {entry && <ShiftChip code={entryLabel(entry)} codes={data.shiftCodes} className="w-full !px-0" />}
                      </Cell>
                    );
                  })}
                </div>
                <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-ink-soft">
                  {data.shiftCodes.filter((c) => used.has(c.code)).map((c) => (
                    <li key={c.code} className="flex items-center gap-2"><ShiftChip code={c.code} codes={data.shiftCodes} />{c.name}</li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-ink-soft">Klik tanggal dinas mendatang untuk mengajukan tukar dinas.</p>
              </>
            )}
    </FormCard>
  );
}
