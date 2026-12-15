import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronRight,
  Download,
  Eye,
  History,
  Info,
  Loader2,
  MoreHorizontal,
  Pencil,
  PlusCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  Hammer,
  Check,
  X,
  ArrowUpRight,
} from 'lucide-react';

/**
 * Kartu "Prioritas & Status Produk". Data kartu dari GET /api/dashboard/production-status
 * (services/productionStatusService.js): severity, langkah (stepper), alerts, info, slot, aksi utama.
 * Aksi utama tunggal + menu ⋯ (Lanjutkan edit, Preview, Unduh PDF, Riwayat). Tombol cetak GAS dihapus (2026-12-15).
 */

// Gaya per severity: kartu, ikon, badge (pill), garis atas zona isi.
const SEVERITY_STYLE = {
  danger: {
    card: 'border-red-200 bg-gradient-to-b from-red-50/60 to-white',
    icon: 'bg-red-100/80 text-red-600',
    badge: 'bg-red-100 text-red-700 border-red-200/80',
    divider: 'border-red-100',
    dot: 'bg-red-500',
    Icon: AlertCircle,
  },
  warn: {
    card: 'border-slate-200 bg-white hover:border-[#4D99D3]/40',
    icon: 'bg-amber-50 text-amber-600 border border-amber-100',
    badge: 'bg-amber-50 text-amber-700 border-amber-200/80',
    divider: 'border-slate-100',
    dot: 'bg-amber-500',
    Icon: null,
  },
  info: {
    card: 'border-slate-200 bg-white hover:border-[#4D99D3]/40',
    icon: 'bg-[#4D99D3]/10 text-[#1A499A] border border-[#4D99D3]/20',
    badge: 'bg-[#4D99D3]/10 text-[#1A499A] border-[#4D99D3]/30',
    divider: 'border-slate-100',
    dot: 'bg-[#4D99D3]',
    Icon: null,
  },
  ok: {
    card: 'border-slate-200 bg-white hover:border-emerald-200',
    icon: 'bg-emerald-50 text-emerald-600 border border-emerald-100',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    divider: 'border-slate-100',
    dot: 'bg-emerald-500',
    Icon: null,
  },
  off: {
    card: 'border-slate-200 bg-white',
    icon: 'bg-slate-100 text-slate-500',
    badge: 'bg-slate-100 text-slate-500 border-slate-200',
    divider: 'border-slate-100',
    dot: 'bg-slate-400',
    Icon: null,
  },
};

// Slot Flight Doc / TAF: pill seragam (grid 4 kolom).
const SLOT_STYLE = {
  pdf: { mark: 'check', cls: 'bg-emerald-50 border-emerald-200 text-emerald-700' },
  saved: { mark: 'check', cls: 'bg-emerald-50 border-emerald-200 text-emerald-700' },
  assigned: { mark: 'check', cls: 'bg-emerald-50 border-emerald-200 text-emerald-700' },
  valid: { mark: 'check', cls: 'bg-emerald-50 border-emerald-200 text-emerald-700' },
  warning: { mark: 'dot', cls: 'bg-amber-50 border-amber-200 text-amber-700' },
  error: { mark: 'x', cls: 'bg-amber-100 border-amber-300 text-amber-800' },
  window: { mark: 'dot', cls: 'bg-amber-100 border-amber-300 text-amber-800' },
  unassigned: { mark: 'dot', cls: 'bg-amber-50 border-amber-200 text-amber-700' },
  missed: { mark: 'x', cls: 'bg-red-100/90 border-red-200 text-red-700' },
  missing: { mark: 'x', cls: 'bg-red-50 border-red-200 text-red-600' },
  upcoming: { mark: 'ring', cls: 'bg-slate-100 border-slate-200/80 text-slate-400' },
};

const PRIMARY_ICON = {
  create: PlusCircle,
  edit: Pencil,
  qc: ShieldCheck,
  send: Send,
  preview: Eye,
  open: ChevronRight,
};

// Alur publikasi: "Tahap n/3" + bar 3 segmen + label (rata kiri-tengah-kanan).
const STEP_BAR = {
  done: 'bg-emerald-500',
  current: 'bg-amber-400',
  error: 'bg-red-500',
  warn: 'bg-amber-400',
  running: 'bg-[#4D99D3] animate-pulse',
  todo: 'bg-slate-100',
};
function Stepper({ steps }) {
  if (!steps?.length) return null;
  const idx = steps.findIndex((st) => st.state !== 'done');
  const allDone = idx === -1;
  const cur = allDone ? null : steps[idx];
  const curTone = cur?.state === 'error' ? 'text-red-600' : cur?.state === 'running' ? 'text-[#1A499A]' : 'text-amber-700';
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-slate-400 font-medium truncate min-w-0">Alur Publikasi</span>
        <span className={`font-semibold whitespace-nowrap shrink-0 ${allDone ? 'text-emerald-700' : curTone}`}>
          {allDone ? 'Selesai' : `${idx + 1}/${steps.length} · ${cur.label}`}
        </span>
      </div>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map((st, i) => (
          <div
            key={st.key}
            title={st.detail ? `${st.label}: ${st.detail}` : st.label}
            className={`h-1.5 rounded-full ${i === idx && st.state === 'todo' ? STEP_BAR.current : STEP_BAR[st.state] || STEP_BAR.todo}`}
          />
        ))}
      </div>
      <div className="flex justify-between text-[11px] text-slate-400">
        {steps.map((st, i) => (
          <span key={st.key} className={i === idx || st.state === 'done' ? 'text-slate-700 font-medium' : ''}>{st.label}</span>
        ))}
      </div>
    </div>
  );
}

function SlotMark({ mark }) {
  if (mark === 'check') return <Check size={12} strokeWidth={2.5} />;
  if (mark === 'x') return <X size={12} strokeWidth={2.5} />;
  if (mark === 'dot') return <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />;
  return <span className="w-1.5 h-1.5 rounded-full border border-slate-400" />;
}

function Slots({ slots }) {
  if (!slots?.length) return null;
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {slots.map((s) => {
        const st = SLOT_STYLE[s.state] || SLOT_STYLE.upcoming;
        return (
          <div key={s.hour} title={`${s.hour} UTC — ${s.label}`} className={`flex items-center justify-center gap-1 py-1 rounded-lg border text-xs font-bold ${st.cls}`}>
            <span>{s.hour}</span>
            <SlotMark mark={st.mark} />
          </div>
        );
      })}
    </div>
  );
}

function MoreMenu({ items }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  const visible = items.filter(Boolean);
  if (!visible.length) return null;
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-9 h-9 rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-700 flex items-center justify-center transition-all"
        title="Aksi lainnya"
        aria-label="Aksi lainnya"
        aria-expanded={open}
      >
        <MoreHorizontal size={15} />
      </button>
      {open && (
        <div className="absolute right-0 bottom-full mb-1 z-30 w-48 bg-white border border-[#E6E7E8] rounded-xl shadow-lg py-1">
          {visible.map((it) => {
            const Icon = it.icon;
            return (
              <button
                key={it.label}
                type="button"
                disabled={it.disabled}
                title={it.disabled ? it.disabledHint : undefined}
                onClick={() => { setOpen(false); it.onClick(); }}
                className="w-full px-3 py-1.5 text-left text-[12px] font-semibold text-slate-700 hover:bg-slate-50 disabled:text-slate-300 disabled:hover:bg-white flex items-center gap-2"
              >
                {Icon && <Icon size={13} />} {it.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Kartu modul tanpa status (produk lain yang dicentang di Admin → Produk Dashboard). */
export function ModuleTile({ title, subtitle, Icon, onNav }) {
  return (
    <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_25px_-5px_rgba(15,23,42,0.07)]">
      <div>
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
            {Icon ? <Icon size={16} /> : <Hammer size={16} />}
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold tracking-wide uppercase bg-slate-100 text-slate-500 border border-slate-200">
            Tanpa status
          </span>
        </div>
        <h3 className="font-display text-[15px] font-bold text-[#182168] leading-snug line-clamp-2">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      <div className="mt-4 pt-1">
        <button type="button" onClick={onNav} className="w-full h-9 px-3 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 hover:border-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all">
          Buka halaman <ArrowUpRight size={14} className="text-slate-400" />
        </button>
      </div>
    </article>
  );
}

/**
 * @param card  objek kartu dari server
 * @param row   baris arsip (/api/dashboard) untuk Harian/Mingguan/Bandara — dipakai aksi QC/preview/unduh/sosmed
 * @param Icon  ikon produk (navConfig)
 * @param on*   handler aksi
 */
export default function ProductionTile({ card, row, Icon, onCreate, onEdit, onQc, onSend, onPreview, onDownload, onHistory, onOpen, busy = false }) {
  const sev = SEVERITY_STYLE[card.severity] || SEVERITY_STYLE.info;
  const SevIcon = sev.Icon;
  const isDated = ['harian', 'mingguan', 'bandara'].includes(card.type);
  const qcPass = row?.statusQC === 'QC PASS';
  const alerts = card.alerts || [];
  const shownAlerts = alerts.slice(0, 2);

  const runPrimary = () => {
    const a = card.primaryAction;
    if (!a) return;
    if (a.key === 'create') return onCreate?.();
    if (a.key === 'edit') return onEdit?.(row);
    if (a.key === 'qc') return row && onQc?.(row);
    if (a.key === 'send') return row && onSend?.(row);
    if (a.key === 'preview') return row && onPreview?.(row);
    return onOpen?.(a.params);
  };
  const PrimaryIcon = PRIMARY_ICON[card.primaryAction?.key] || ChevronRight;
  const primaryDisabled = busy || (['qc', 'send', 'preview'].includes(card.primaryAction?.key) && !row);

  const menuItems = isDated
    ? [
      row && card.primaryAction?.key !== 'edit' && { label: 'Lanjutkan edit', icon: Pencil, onClick: () => onEdit?.(row) },
      row && card.primaryAction?.key !== 'preview' && { label: 'Preview', icon: Eye, onClick: () => onPreview?.(row) },
      row && card.type !== 'bandara' && {
        label: 'Unduh PDF', icon: Download, onClick: () => onDownload?.(row), disabled: !qcPass, disabledHint: 'Butuh QC PASS',
      },
      row && ['send', 'preview'].includes(card.primaryAction?.key) && card.meta?.statusSosmed !== 'Terkirim' && card.primaryAction?.key !== 'send' && {
        label: 'Kirim Sosmed', icon: Send, onClick: () => onSend?.(row), disabled: !qcPass, disabledHint: 'Butuh QC PASS',
      },
      row && card.meta?.statusSosmed === 'Terkirim' && { label: 'Kirim Ulang Sosmed', icon: RefreshCw, onClick: () => onSend?.(row) },
      row && { label: 'Riwayat', icon: History, onClick: () => onHistory?.(row) },
    ]
    : card.menu?.length
      ? card.menu.map((m) => ({ label: m.label, icon: ChevronRight, onClick: () => onOpen?.(m.params) }))
      : [card.primaryAction?.key !== 'open' && { label: 'Buka halaman', icon: ChevronRight, onClick: () => onOpen?.() }];

  // Bobot tombol berjenjang: merah solid hanya untuk kritis; tindakan rutin soft-fill biru; normal/buka outline.
  const ctaClass = card.severity === 'danger'
    ? 'bg-red-600 hover:bg-red-700 active:bg-red-800 text-white shadow-sm shadow-red-600/20'
    : (card.severity === 'ok' || card.severity === 'off' || card.primaryAction?.key === 'open' || card.primaryAction?.key === 'preview')
      ? 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 hover:border-slate-300'
      : 'bg-[#1A499A]/[0.06] hover:bg-[#182168] text-[#182168] hover:text-white border border-[#1A499A]/20 hover:border-[#182168]';
  const isOutline = ctaClass.startsWith('bg-white');
  const infoLines = [...(card.info || []), card.meta?.forecaster && `Forecaster: ${card.meta.forecaster}`].filter(Boolean);
  const hasSteps = card.steps?.length > 0;
  const hasSlots = card.meta?.slots?.length > 0;

  return (
    <article className={`group relative flex flex-col justify-between rounded-2xl border p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_25px_-5px_rgba(15,23,42,0.07)] ${sev.card} ${card.urgent ? (card.severity === 'danger' ? 'ring-2 ring-red-300/70' : 'ring-2 ring-amber-300/80') : ''}`}>
      <div>
        {/* Zona 1: ikon + badge status */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${sev.icon}`}>
            {Icon ? <Icon size={16} /> : <Info size={16} />}
          </span>
          <span title={card.stageLabel} className={`min-w-0 max-w-[75%] inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-bold tracking-wide uppercase whitespace-nowrap overflow-hidden ${sev.badge}`}>
            {card.stage === 'sending'
              ? <Loader2 size={12} className="animate-spin" />
              : SevIcon ? <SevIcon size={12} className="shrink-0" /> : <span className={`w-1.5 h-1.5 shrink-0 rounded-full ${sev.dot}`} />}
            <span className="truncate">{card.stageLabel}</span>
          </span>
        </div>

        {/* Zona 2: judul utuh (maks. 2 baris) + target/jadwal */}
        <div className="mb-3.5">
          <h3 className="font-display text-[15px] font-bold text-[#182168] leading-snug line-clamp-2" title={card.label}>{card.label}</h3>
          <p className="text-xs text-slate-500 mt-0.5">{card.targetLabel}</p>
        </div>

        {/* Zona 3: isi dinamis */}
        <div className={`space-y-2.5 pt-2.5 border-t ${sev.divider}`}>
          <Stepper steps={card.steps} />
          <Slots slots={card.meta?.slots} />

          {alerts.length > 0 && (
            <ul className="space-y-1">
              {shownAlerts.map((a) => (
                <li key={a} className={`text-[11px] font-medium flex items-start gap-1 ${card.severity === 'danger' ? 'text-red-600' : 'text-amber-700'}`} title={a}>
                  <AlertCircle size={14} className="shrink-0" />
                  <span className="line-clamp-2">{a}</span>
                </li>
              ))}
              {alerts.length > 2 && <li className="text-[11px] text-slate-400 pl-[18px]">+{alerts.length - 2} lainnya</li>}
            </ul>
          )}

          {infoLines.length > 0 && (hasSteps || hasSlots) && (
            <div className="space-y-0.5">
              {infoLines.map((t) => (
                <p key={t} className="text-[11px] text-slate-500 truncate" title={t}>{t}</p>
              ))}
            </div>
          )}

          {/* Kartu tanpa langkah/slot (Aerodrome, METAR, Libur): ringkasan dalam kotak */}
          {!hasSteps && !hasSlots && (
            <div className={`rounded-xl px-3 py-2 border space-y-0.5 ${card.severity === 'ok' ? 'bg-emerald-50/40 border-emerald-100/80' : 'bg-slate-50/80 border-slate-100'}`}>
              {infoLines.length > 0
                ? infoLines.map((t) => <p key={t} className="text-xs text-slate-600">{t}</p>)
                : <p className="text-xs text-slate-500">{card.stageLabel}</p>}
            </div>
          )}
        </div>
      </div>

      {/* Zona 4: tombol aksi (bobot sesuai urgensi) + menu ⋯ */}
      <div className="mt-4 pt-1 flex items-center gap-1.5">
        {card.primaryAction ? (
          <button
            type="button"
            onClick={runPrimary}
            disabled={primaryDisabled}
            className={`flex-1 min-w-0 h-9 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none ${ctaClass}`}
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : card.primaryAction.key !== 'open' && <PrimaryIcon size={14} />}
            <span className="truncate">{card.primaryAction.label}</span>
            {card.primaryAction.key === 'open' && <ArrowUpRight size={14} className={isOutline ? 'text-slate-400' : ''} />}
          </button>
        ) : (
          <span className="flex-1 h-9 flex items-center text-xs text-slate-400">Tidak ada tindakan hari ini</span>
        )}
        <MoreMenu items={menuItems} />
      </div>
    </article>
  );
}
