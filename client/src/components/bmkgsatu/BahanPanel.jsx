import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, RefreshCw } from 'lucide-react';
import api from '@/api/client';
import { useDataChange } from '@/hooks/useRealtime';
import { SegmentedTabs } from '@/components/form';
import TemplatePanel from './TemplatePanel';

const HALF_HOUR = 30 * 60000;
const GRACE = 10 * 60000; // METAR diambil portal pada menit 03/33; sebelum lewat 10 menit belum dianggap kosong
const TAF_HOURS = ['00', '06', '12', '18'];
const pad = (n) => String(n).padStart(2, '0');
const hhmm = (d) => `${pad(d.getUTCHours())}.${pad(d.getUTCMinutes())}`;
const day = (d) => d.toISOString().slice(0, 10);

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

function CodeRow({ title, note, code }) {
  const [state, setState] = useState('');
  const copy = async () => {
    setState((await copyText(code)) ? 'ok' : 'gagal');
    setTimeout(() => setState(''), 1800);
  };
  return (
    <li className="border-t border-line px-4 py-3 first:border-t-0">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 text-[13px] font-semibold text-ink">
          {title} {note && <span className="font-normal text-slate-600">{note}</span>}
        </p>
        <button type="button" onClick={copy} aria-label={`Salin ${title}`} className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line px-2 py-1 text-xs font-semibold text-accent hover:bg-sunken">
          {state === 'ok' ? <Check size={13} /> : <Copy size={13} />} {state === 'ok' ? 'Tersalin' : state === 'gagal' ? 'Gagal' : 'Salin'}
        </button>
      </div>
      <p className="mt-1 break-words font-mono text-xs leading-relaxed text-slate-700">{code}</p>
    </li>
  );
}

/** Slot METAR 30 menitan hari ini (UTC) sampai sekarang: ada / kosong. */
function metarSlots(items, now) {
  const start = Date.parse(`${day(now)}T00:00:00Z`);
  const filled = new Set(items
    .filter((m) => m.observed_at && !/^SPECI\b/.test(m.sandi_metar || ''))
    .map((m) => Date.parse(m.observed_at)));
  const slots = [];
  for (let t = start; t + GRACE <= now.getTime(); t += HALF_HOUR) slots.push({ t, ada: filled.has(t) });
  return slots;
}

/** Sandi terakhir dari database portal untuk disalin ke BMKGSatu, dan slot hari ini yang belum tercatat. */
function SandiPanel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const now = new Date();
      const today = day(now);
      const yesterday = day(new Date(now.getTime() - 86400000));
      const [metar, metarOld, taf, tafOld] = await Promise.all([
        api.getMetarDb({ date: today }), api.getMetarDb({ date: yesterday }),
        api.getTafDb({ date: today }), api.getTafDb({ date: yesterday }),
      ]);
      setData({
        now,
        metar: [...metar.items, ...metarOld.items].filter((m) => m.observed_at).slice(0, 4),
        taf: [...taf.items, ...tafOld.items].slice(0, 2),
        slots: metarSlots(metar.items, now),
        tafHours: new Set(taf.items.map((t) => pad(Number(t.jam_utc)))),
      });
      setError('');
    } catch (err) {
      setError(err.message || 'Data portal gagal dimuat.');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, [load]);
  useDataChange(['taf', 'metar'], load, { includeOwn: true });

  const missing = data ? data.slots.filter((s) => !s.ada) : [];
  const passedTaf = data ? TAF_HOURS.filter((h) => Number(h) <= data.now.getUTCHours()) : [];
  const missingTaf = passedTaf.filter((h) => !data.tafHours.has(h));

  return (
    <>
        {error && <p role="alert" className="px-4 py-3 text-[13px] text-red-700">{error}</p>}
        {!data && !error && <p className="px-4 py-3 text-[13px] text-slate-600">Memuat data portal…</p>}
        {data && (
          <>
            <section className="border-b border-line px-4 py-3 text-[13px]">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold text-ink">Tercatat hari ini ({day(data.now).split('-').reverse().join('/')} UTC)</h3>
                <button type="button" onClick={load} disabled={busy} aria-label="Muat ulang data portal" className="rounded-lg p-1 text-slate-600 hover:bg-sunken disabled:opacity-50">
                  <RefreshCw size={14} className={busy ? 'animate-spin' : ''} />
                </button>
              </div>
              <p className={`mt-1.5 ${missing.length ? 'text-amber-800' : 'text-slate-600'}`}>
                METAR {data.slots.length - missing.length} dari {data.slots.length} slot
                {missing.length > 0 && <>. Belum ada: <span className="font-mono">{missing.slice(-8).map((s) => hhmm(new Date(s.t))).join(', ')}</span>{missing.length > 8 && ` dan ${missing.length - 8} slot sebelumnya`}</>}
              </p>
              <p className={`mt-1 ${missingTaf.length ? 'text-amber-800' : 'text-slate-600'}`}>
                TAF {passedTaf.length - missingTaf.length} dari {passedTaf.length} slot
                {missingTaf.length > 0 && <>. Belum ada: <span className="font-mono">{missingTaf.map((h) => `${h}Z`).join(', ')}</span></>}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">Dihitung dari Data TAF dan Data METAR portal, bukan dari BMKGSatu.</p>
            </section>
            <section>
              <h3 className="px-4 pt-3 text-[13px] font-semibold text-slate-600">METAR / SPECI terakhir</h3>
              {data.metar.length ? (
                <ul>{data.metar.map((m) => {
                  const at = new Date(m.observed_at);
                  return <CodeRow key={m.id} title={`${/^SPECI\b/.test(m.sandi_metar) ? 'SPECI' : 'METAR'} ${hhmm(at)}`} note={day(at) === day(data.now) ? '' : 'kemarin'} code={m.sandi_metar} />;
                })}</ul>
              ) : <p className="px-4 py-2 text-[13px] text-slate-600">Belum ada METAR sejak kemarin.</p>}
            </section>
            <section className="border-t border-line">
              <h3 className="px-4 pt-3 text-[13px] font-semibold text-slate-600">TAF terakhir</h3>
              {data.taf.length ? (
                <ul>{data.taf.map((t) => <CodeRow key={t.id} title={`TAF ${pad(Number(t.jam_utc))}Z`} note={t.tanggal_utc === day(data.now) ? '' : 'kemarin'} code={t.sandi_taf} />)}</ul>
              ) : <p className="px-4 py-2 text-[13px] text-slate-600">Belum ada TAF sejak kemarin.</p>}
            </section>
          </>
        )}
    </>
  );
}

const TABS = [{ id: 'template', label: 'Template' }, { id: 'sandi', label: 'TAF & METAR' }];

export default function BahanPanel() {
  const [tab, setTab] = useState('template');
  return (
    <aside aria-label="Bahan isian" className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-line bg-surface">
      <div className="border-b border-line p-2">
        <SegmentedTabs items={TABS} value={tab} onChange={setTab} size="sm" fullWidth />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto custom-scrollbar">{tab === 'template' ? <TemplatePanel /> : <SandiPanel />}</div>
    </aside>
  );
}
