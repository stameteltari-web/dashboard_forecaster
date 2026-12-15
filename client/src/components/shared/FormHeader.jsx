import React from 'react';
import { useApp } from '../../context/AppContext';
import { Button, Badge, fieldClass, CARD_CLASS } from '../form';

/**
 * Bar header form produk yang ringkas dan menempel (sticky) saat halaman di-scroll.
 * Isi: tanggal, forecaster, Mulai Kerja, status form (Terkunci/Terbuka + auto-save),
 * slot `extra` (mis. tab Hari 1-2-3 Harian), lalu tombol aksi (Preview & Unduh, Simpan).
 * Gaya mengikuti skill bmkg-form-ui (§5 header sticky).
 */
function AutoSaveToggle({ enabled, setEnabled, status, lastSaved }) {
  const timeStr = lastSaved
    ? lastSaved.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    : null;
  const cfg = {
    idle: { icon: 'fas fa-circle', color: 'text-slate-500', text: enabled ? 'Auto-save aktif' : 'Auto-save nonaktif' },
    saving: { icon: 'fas fa-spinner fa-spin', color: 'text-[#1A499A]', text: 'Menyimpan…' },
    saved: { icon: 'fas fa-check-circle', color: 'text-[#3f7a2c]', text: `Tersimpan ${timeStr || ''}` },
    error: { icon: 'fas fa-exclamation-circle', color: 'text-[#DD101A]', text: 'Gagal auto-save' },
  }[status] || { icon: 'fas fa-circle', color: 'text-slate-500', text: '' };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      onClick={() => setEnabled(!enabled)}
      title={`${cfg.text} — klik untuk ${enabled ? 'mematikan' : 'mengaktifkan'} auto-save ke server`}
      className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E7E8] bg-white px-2 py-1 hover:border-[#1A499A]/30"
    >
      <span className={`relative w-7 h-4 rounded-full transition-colors ${enabled ? 'bg-[#60A945]' : 'bg-slate-300'}`}>
        <span className={`absolute top-0.5 w-3 h-3 bg-white rounded-full shadow-sm transition-transform ${enabled ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
      </span>
      <i className={`${cfg.icon} ${cfg.color} text-[11px]`} aria-hidden="true" />
      <span className={`hidden 2xl:inline font-display text-xs font-semibold ${cfg.color}`}>{cfg.text}</span>
    </button>
  );
}

export default function FormHeader({
  dateLabel = 'Tanggal',
  date,
  onDateChange,
  forecaster,
  onForecasterChange,
  onStartWork,
  isLocked,
  startLabel,
  autoSave,
  extra,
  actions,
}) {
  const { forecasters } = useApp();

  return (
    <div className={`${CARD_CLASS} sticky top-2 z-30 mb-4 px-2.5 py-2 bg-white/95 backdrop-blur-md flex flex-wrap items-center gap-2`}>
      {/* Identitas form */}
      <div className="order-1 flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5" title={dateLabel}>
          <i className="fas fa-calendar-day text-[#1A499A] text-sm" aria-hidden="true" />
          <span className="sr-only">{dateLabel}</span>
          <input
            id="form-header-date"
            type="date"
            value={date}
            onChange={(e) => onDateChange(e.target.value)}
            className={`${fieldClass({ size: 'sm' })} max-w-[150px]`}
            aria-label={dateLabel}
            title={dateLabel}
          />
        </label>

        <label className="flex items-center gap-1.5" title="Forecaster On Duty">
          <i className="fas fa-user-tie text-[#1A499A] text-sm" aria-hidden="true" />
          <span className="sr-only">Forecaster On Duty</span>
          <select
            id="form-header-forecaster"
            value={forecaster}
            onChange={(e) => onForecasterChange(e.target.value)}
            className={`${fieldClass({ size: 'sm' })} max-w-[200px]`}
            aria-label="Forecaster On Duty"
          >
            <option value="" disabled>Pilih forecaster…</option>
            {forecasters.map((f) => (
              <option key={f.name} value={f.name}>{f.name}</option>
            ))}
          </select>
        </label>

        <Button variant="navy" size="sm" icon="fas fa-play text-[#FAC016]" onClick={onStartWork}>
          {startLabel || (isLocked ? 'Mulai Kerja' : 'Ganti Data')}
        </Button>
        <Badge tone={isLocked ? 'neutral' : 'success'} icon={`fas fa-${isLocked ? 'lock' : 'unlock'}`}>
          {isLocked ? 'Terkunci' : 'Terbuka'}
        </Badge>
        {autoSave && !isLocked && <AutoSaveToggle {...autoSave} />}
      </div>

      {/* Slot tambahan (tab hari/periode) — baris sendiri di layar < 2xl */}
      {extra && (
        <div className="order-3 2xl:order-2 basis-full 2xl:basis-0 2xl:flex-1 min-w-0 2xl:min-w-[460px]">
          {extra}
        </div>
      )}

      {/* Aksi */}
      {actions && (
        <div className="order-2 2xl:order-3 ml-auto flex items-center gap-2">
          {actions}
        </div>
      )}
    </div>
  );
}
