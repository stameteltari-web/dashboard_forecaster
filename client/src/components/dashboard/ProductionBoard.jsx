import React, { createElement, useState } from 'react';
import {
  Check, ChevronRight, Download, Eye, History, Loader2, MoreHorizontal, Pencil, PlusCircle, RefreshCw, Send, ShieldCheck, X,
} from 'lucide-react';
import Clock from '@/components/shared/Clock';
import useDismiss from '@/hooks/useDismiss';
import { useRealtimeState } from '@/hooks/useRealtime';
import { CLIENT_ID } from '@/utils/clientId';

/**
 * Papan produksi: status semua produk dalam bentuk papan jadwal bandara. Satu baris = satu produk,
 * urutannya dari server (yang mendesak di atas). Data: GET /api/dashboard/production-status.
 */

const COLS = '@2xl:grid-cols-[minmax(0,1fr)_16rem] @4xl:grid-cols-[minmax(11rem,1.15fr)_minmax(10rem,0.85fr)_minmax(12rem,1.4fr)_14.5rem]';

// Warna per severity: baris, ubin ikon, pil status.
const SEVERITY = {
  danger: { row: 'bg-red-50/60', icon: 'bg-red-100 text-red-600', pill: 'border-red-200 bg-red-100 text-red-700', dot: 'bg-red-500' },
  warn: { row: '', icon: 'border border-amber-100 bg-amber-50 text-amber-600', pill: 'border-amber-200 bg-amber-50 text-amber-700', dot: 'bg-amber-500' },
  info: { row: '', icon: 'border border-blue-100 bg-blue-50 text-accent', pill: 'border-blue-200 bg-blue-50 text-accent', dot: 'bg-blue-400' },
  ok: { row: '', icon: 'border border-emerald-100 bg-emerald-50 text-emerald-600', pill: 'border-emerald-200 bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  off: { row: '', icon: 'bg-slate-100 text-slate-500', pill: 'border-slate-200 bg-slate-100 text-slate-500', dot: 'bg-slate-400' },
};

const STEP = {
  done: 'bg-emerald-500',
  error: 'bg-red-500',
  warn: 'bg-amber-400',
  running: 'bg-blue-400 animate-pulse',
  todo: 'bg-slate-200',
};

const OK = { Icon: Check, cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' };
const WARN = { dot: 'bg-amber-500', cls: 'border-amber-200 bg-amber-50 text-amber-700' };
const BAD = { Icon: X, cls: 'border-red-200 bg-red-50 text-red-700' };
const SLOT = {
  pdf: OK, saved: OK, assigned: OK, valid: OK,
  warning: WARN, unassigned: WARN,
  window: { ...WARN, cls: 'border-amber-300 bg-amber-100 text-amber-800' },
  error: BAD, missed: BAD, missing: BAD,
  upcoming: { dot: 'border border-slate-400', cls: 'border-slate-200 bg-slate-100 text-slate-500' },
};

const ACTION_ICON = { create: PlusCircle, edit: Pencil, qc: ShieldCheck, send: Send, preview: Eye };

function Steps({ steps }) {
  const current = steps.findIndex((s) => s.state !== 'done');
  return (
    <div className="max-w-52">
      <div className="flex gap-1">
        {steps.map((s, i) => (
          <span
            key={s.key}
            title={s.detail ? `${s.label}: ${s.detail}` : s.label}
            className={`h-1.5 flex-1 rounded-full ${i === current && s.state === 'todo' ? STEP.warn : STEP[s.state] || STEP.todo}`}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between gap-2 text-xs">
        {steps.map((s, i) => <span key={s.key} className={i === current ? 'font-semibold text-ink' : 'text-slate-500'}>{s.label.replace(' (otomatis)', '')}</span>)}
      </div>
    </div>
  );
}

function Slots({ slots }) {
  return (
    <ul className="flex gap-1.5">
      {slots.map((s) => {
        const st = SLOT[s.state] || SLOT.upcoming;
        return (
          <li key={s.hour} title={`${s.hour} UTC: ${s.label}`} className={`flex h-8 w-11 items-center justify-center gap-1 rounded-lg border font-mono text-sm font-semibold ${st.cls}`}>
            {s.hour}
            {st.Icon ? <st.Icon size={12} strokeWidth={3} aria-hidden="true" /> : <span className={`size-1.5 rounded-full ${st.dot}`} aria-hidden="true" />}
            <span className="sr-only">{s.label}</span>
          </li>
        );
      })}
    </ul>
  );
}

// Slot 30 menit atau per jam. Yang kosong bergaris tepi supaya terbaca tanpa melihat warnanya.
const TICK = {
  ok: 'h-5 bg-emerald-500',
  unsent: 'h-5 bg-amber-400',
  error: 'h-5 bg-red-600',
  missing: 'h-5 border-2 border-red-500',
  waiting: 'h-5 bg-blue-400 animate-pulse',
  upcoming: 'h-2 bg-slate-200',
};
const LEGEND = [['ok', 'ada'], ['unsent', 'belum terkirim'], ['error', 'galat'], ['missing', 'kosong'], ['waiting', 'sekarang']];

function Timeline({ slots, unit }) {
  const states = new Set(slots.map((s) => s.state));
  return (
    <div>
      <ul className="flex items-end gap-px @2xl:gap-0.5">
        {slots.map((s) => {
          const hour = Number(s.time.slice(0, 2));
          const mark = s.time.endsWith('.00') && hour % 3 === 0;
          return (
            <li key={s.time} title={`${s.time} ${unit}: ${s.label}`} className="relative min-w-0 flex-1 pb-4">
              <span className={`block rounded-sm ${TICK[s.state] || TICK.upcoming}`} />
              <span className="sr-only">{s.time} {unit}: {s.label}</span>
              {mark && <span className="absolute bottom-0 left-0 font-mono text-xs leading-none text-slate-500" aria-hidden="true">{s.time.slice(0, 2)}</span>}
            </li>
          );
        })}
      </ul>
      <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500" aria-hidden="true">
        {LEGEND.filter(([id]) => states.has(id)).map(([id, label]) => (
          <span key={id} className="flex items-center gap-1.5"><span className={`w-2.5 rounded-sm ${TICK[id].replace('h-5', 'h-2.5').replace(' animate-pulse', '')}`} />{label}</span>
        ))}
      </p>
    </div>
  );
}

function RowMenu({ items, label }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const visible = items.filter(Boolean);
  if (!visible.length) return <span className="size-9 shrink-0" />;
  return (
    <div ref={ref} className="relative shrink-0">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`Aksi lain ${label}`} className="flex size-9 items-center justify-center rounded-lg border border-slate-200 bg-surface text-slate-500 hover:bg-slate-50 hover:text-slate-700">
        <MoreHorizontal size={18} />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-20 mt-1 w-52 rounded-xl bg-surface p-1 text-ink shadow-xl ring-1 ring-line">
          {visible.map(({ label: text, icon, onClick, disabled, hint }) => (
            <button
              key={text}
              type="button"
              disabled={disabled}
              title={disabled ? hint : undefined}
              onClick={() => { setOpen(false); onClick(); }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium enabled:hover:bg-sunken"
            >
              {createElement(icon, { size: 15, className: 'text-accent', 'aria-hidden': true })} {text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Aksi Harian/Mingguan/Bandara memakai baris arsip (`row`); produk lain hanya membuka halamannya.
function menuFor(card, row, h) {
  // Lewotobi cuaca buruk yang masih berlaku (punya rowRef) bisa dikirim ke sosmed.
  if (card.type === 'lewotobi' && row) {
    return [
      { label: 'Edit terbitan', icon: Pencil, onClick: () => h.onEdit(row) },
      { label: 'Buat terbitan baru', icon: ChevronRight, onClick: () => h.onOpen() },
      card.meta?.statusSosmed === 'Terkirim' && { label: 'Kirim Ulang Sosmed', icon: RefreshCw, onClick: () => h.onSend(row) },
      { label: 'Riwayat', icon: History, onClick: () => h.onHistory(row) },
    ];
  }
  if (!['harian', 'mingguan', 'bandara'].includes(card.type)) {
    if (card.menu?.length) return card.menu.map((m) => ({ label: m.label, icon: ChevronRight, onClick: () => h.onOpen(m.params) }));
    return [card.primaryAction?.key !== 'open' && { label: 'Buka halaman', icon: ChevronRight, onClick: () => h.onOpen() }];
  }
  if (!row) return [];
  const key = card.primaryAction?.key;
  const sosmed = card.meta?.statusSosmed;
  const needQc = { disabled: row.statusQC !== 'QC PASS', hint: 'Butuh QC PASS' };
  return [
    key !== 'edit' && { label: 'Lanjutkan edit', icon: Pencil, onClick: () => h.onEdit(row) },
    key !== 'preview' && { label: 'Preview', icon: Eye, onClick: () => h.onPreview(row) },
    card.type !== 'bandara' && { label: 'Unduh PDF', icon: Download, onClick: () => h.onDownload(row), ...needQc },
    key === 'preview' && sosmed !== 'Terkirim' && { label: 'Kirim Sosmed', icon: Send, onClick: () => h.onSend(row), ...needQc },
    sosmed === 'Terkirim' && { label: 'Kirim Ulang Sosmed', icon: RefreshCw, onClick: () => h.onSend(row) },
    { label: 'Riwayat', icon: History, onClick: () => h.onHistory(row) },
  ];
}

/** Siapa yang sedang membuka form produk ini, di komputer mana pun. */
function Editors({ editors }) {
  if (!editors.length) return null;
  return (
    <p className="mt-1 flex items-start gap-1.5 text-xs text-accent">
      <Pencil size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>Sedang diedit: {editors.map((e) => `${e.name} (${e.label})`).join(', ')}</span>
    </p>
  );
}

function BoardRow({ card, row, icon, busy, editors, handlers: h, infoColumn }) {
  const Icon = icon;
  const sev = SEVERITY[card.severity] || SEVERITY.info;
  const action = card.primaryAction;
  const alerts = card.alerts || [];
  const info = [...(card.info || []), card.meta?.forecaster && `Forecaster: ${card.meta.forecaster}`].filter(Boolean);
  const notes = alerts.length || infoColumn ? alerts : info;
  const ActionIcon = ACTION_ICON[action?.key];

  const run = () => {
    switch (action.key) {
      case 'create': return h.onCreate();
      case 'edit': return h.onEdit(row);
      case 'qc': return row && h.onQc(row);
      case 'send': return row && h.onSend(row);
      case 'preview': return row && h.onPreview(row);
      default: return h.onOpen(action.params);
    }
  };
  const isRoutine = ['ok', 'off'].includes(card.severity) || ['open', 'preview'].includes(action?.key);
  // Merah penuh hanya untuk yang kritis; tindakan rutin biru muda; sekadar membuka halaman garis tepi.
  const cta = card.severity === 'danger'
    ? 'border-red-600 bg-red-600 text-white hover:bg-red-700'
    : isRoutine
      ? 'border-slate-200 bg-surface text-slate-700 hover:border-slate-300 hover:bg-slate-50'
      : 'border-blue-200 bg-blue-50 text-ink hover:border-[#1A499A] hover:bg-[#1A499A] hover:text-white';
  const rowTone = card.urgent && card.severity !== 'danger' ? 'bg-amber-50/70' : sev.row;

  return (
    <li className={`relative grid grow items-center gap-x-5 gap-y-3 border-t border-line px-4 py-3 last:rounded-b-2xl ${COLS} ${rowTone}`}>
      <div className="flex min-w-0 items-center gap-3">
        {Icon && <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${sev.icon}`}><Icon size={17} aria-hidden="true" /></span>}
        <div className="min-w-0">
          <h3 className="font-display text-sm font-semibold leading-snug text-ink">{card.label}</h3>
          <p className="text-xs text-slate-500">{card.targetLabel}</p>
        </div>
      </div>

      <div className="empty:hidden @2xl:order-3 @2xl:empty:block @4xl:order-none">
        {infoColumn && info.length > 0 ? <p className="text-xs text-ink-soft">{info.join(' · ')}</p> : card.steps?.length > 0 ? <Steps steps={card.steps} /> : card.meta?.slots?.length > 0 ? <Slots slots={card.meta.slots} /> : null}
      </div>

      <div className="min-w-0 @2xl:order-4 @4xl:order-none">
        <p className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-display text-xs font-semibold ${sev.pill}`}>
          {card.stage === 'sending'
            ? <Loader2 size={12} className="animate-spin" aria-hidden="true" />
            : <span className={`size-1.5 shrink-0 rounded-full ${sev.dot}`} aria-hidden="true" />}
          {card.stageLabel}
        </p>
        {notes.length > 0 && (
          <p className={`mt-1 ${card.type === 'metar' ? '' : 'line-clamp-2'} text-xs ${!alerts.length ? 'text-slate-500' : card.severity === 'danger' ? 'text-red-700' : 'text-amber-700'}`} title={[...alerts, ...info].join('\n')}>
            {notes.slice(0, 2).join(' · ')}{notes.length > 2 && ` · +${notes.length - 2} lainnya`}
          </p>
        )}
        <Editors editors={editors} />
      </div>

      <div className="flex items-center justify-end gap-1 @2xl:order-2 @4xl:order-none">
        {action ? (
          <button
            type="button"
            onClick={run}
            disabled={busy || (['qc', 'send', 'preview'].includes(action.key) && !row)}
            className={`flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${cta}`}
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : ActionIcon && <ActionIcon size={14} aria-hidden="true" />}
            <span className="truncate">{action.label}</span>
            {!ActionIcon && <ChevronRight size={14} className="shrink-0" aria-hidden="true" />}
          </button>
        ) : <span className="flex-1 text-center text-xs text-slate-500">Tidak ada tindakan</span>}
        <RowMenu items={menuFor(card, row, h)} label={card.label} />
      </div>

      {card.meta?.timeline?.length > 0 && <div className="col-span-full min-w-0 @2xl:order-5"><Timeline slots={card.meta.timeline} unit={card.meta.unit} /></div>}
    </li>
  );
}

function Tally({ value, label, dot, text }) {
  return (
    <span className={`flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold ${text}`}>
      <span className={`size-2 rounded-full ${dot}`} aria-hidden="true" />
      <strong className="font-mono text-sm tabular-nums">{value}</strong> {label}
    </span>
  );
}

/** Rangka papan (jam + judul). Tamu melihat rangka yang sama dengan ajakan login di dalamnya. */
export function BoardFrame({ summary, online, modeSwitch, children }) {
  return (
    <section className="relative flex h-full flex-col rounded-2xl border border-line bg-surface shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 px-4 py-4">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h2 className="font-display text-xl font-bold text-ink">Papan Produksi</h2>
            {modeSwitch}
            {online !== undefined && (
              <span className="flex items-center gap-1.5 text-xs text-slate-500" title={online ? 'Status berubah sendiri saat ada input dari komputer mana pun' : 'Status tetap diperbarui tiap 60 detik'}>
                <span className={`size-1.5 rounded-full ${online ? 'bg-emerald-500' : 'bg-slate-400'}`} aria-hidden="true" />
                {online ? 'Langsung' : 'Menyambung'}
              </span>
            )}
          </div>
          {summary && (
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
              <Tally value={summary.action} label="perlu tindakan" dot="bg-amber-500" text="text-amber-700" />
              <Tally value={summary.progress} label="proses" dot="bg-blue-400" text="text-accent" />
              <Tally value={summary.done} label="selesai" dot="bg-emerald-500" text="text-emerald-700" />
            </div>
          )}
        </div>
        <Clock />
      </div>
      <div className="@container relative z-10 flex flex-1 flex-col">{children}</div>
    </section>
  );
}

/** infoColumn: kolom kedua berisi ringkasan pekerjaan (papan Observer), bukan tahap produk. */
export default function ProductionBoard({ status, getRow, getIcon, getHandlers, busy, others, onOpenModule, modeSwitch, infoColumn = false }) {
  const { presence, online } = useRealtimeState();
  return (
    <BoardFrame summary={status.summary} online={online} modeSwitch={modeSwitch}>
      {status.error && <p role="alert" className="border-t border-line px-4 py-3 text-sm text-red-700">{status.error}</p>}
      <div className={`hidden gap-x-5 border-t border-line bg-slate-50 px-4 py-2 font-display text-xs font-semibold text-slate-500 @4xl:grid ${COLS}`} aria-hidden="true">
        <span>{infoColumn ? 'Pekerjaan' : 'Produk'}</span><span>{infoColumn ? 'Ringkasan' : 'Tahap atau slot'}</span><span>Status</span><span>Tindakan</span>
      </div>
      <ul className="flex flex-1 flex-col">
        {status.loading && !status.cards.length && [0, 1, 2, 3].map((i) => (
          <li key={i} className="border-t border-line px-4 py-4"><div className="h-8 animate-pulse rounded bg-slate-100" /></li>
        ))}
        {status.cards.map((card) => {
          const row = getRow(card);
          return <BoardRow key={card.id} card={card} row={row} icon={getIcon(card.id)} busy={busy && !!row} editors={presence.filter((p) => p.form === card.type && p.cid !== CLIENT_ID)} handlers={getHandlers(card, row)} infoColumn={infoColumn} />;
        })}
      </ul>
      {others.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
          <span className="text-xs text-slate-500">Modul lain</span>
          {others.map((p) => (
            <button key={p.id} type="button" onClick={() => onOpenModule(p)} className="rounded-lg border border-slate-200 bg-surface px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">{p.label}</button>
          ))}
        </div>
      )}
    </BoardFrame>
  );
}
