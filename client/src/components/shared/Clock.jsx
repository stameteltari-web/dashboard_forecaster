import React, { useEffect, useState } from 'react';

const ZONES = [
  { id: 'UTC', timeZone: 'UTC' },
  { id: 'WITA', timeZone: 'Asia/Makassar' },
];
const read = (date, timeZone) => date.toLocaleTimeString('en-GB', { timeZone, hour12: false }).split(':');

/** Jam UTC & WITA. State detik hanya di sini supaya halaman induk tidak dirender ulang tiap detik. */
export default function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
      {ZONES.map((z) => {
        const [h, m, s] = read(now, z.timeZone);
        return (
          <div key={z.id} className="flex items-end gap-1.5" role="timer" aria-label={`${z.id} ${h}.${m}`}>
            {[...h].map((d, i) => <Flap key={`h${i}`}>{d}</Flap>)}
            <span className="pb-1 font-mono text-xl font-bold text-amber-500" aria-hidden="true">.</span>
            {[...m].map((d, i) => <Flap key={`m${i}`}>{d}</Flap>)}
            <span className="ml-1 pb-0.5 leading-tight">
              <span className="block font-mono text-xs font-semibold tabular-nums text-accent">{s}</span>
              <span className="block font-display text-xs font-semibold text-slate-500">{z.id}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Flap({ children }) {
  return (
    <span className="flap flex h-10 w-8 items-center justify-center font-mono text-2xl font-bold text-white" aria-hidden="true">
      {children}
    </span>
  );
}
