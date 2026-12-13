import React from 'react';
import FormHeader from './FormHeader';
import { Button, SessionBanner } from '../form';

/**
 * Auto-Save status indicator bar.
 */
function AutoSaveBar({ enabled, setEnabled, status, lastSaved }) {
  const timeStr = lastSaved
    ? lastSaved.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : null;

  const statusConfig = {
    idle: { icon: 'fas fa-circle', color: 'text-slate-500', text: enabled ? 'Auto-save ke server aktif' : 'Auto-save ke server nonaktif' },
    saving: { icon: 'fas fa-spinner fa-spin', color: 'text-[#1A499A]', text: 'Menyimpan…' },
    saved: { icon: 'fas fa-check-circle', color: 'text-[#3f7a2c]', text: `Tersimpan ${timeStr || ''}` },
    error: { icon: 'fas fa-exclamation-circle', color: 'text-[#DD101A]', text: 'Gagal auto-save' },
  };

  const cfg = statusConfig[status] || statusConfig.idle;

  return (
    <div className="flex items-center justify-between bg-white border border-[#E6E7E8] rounded-xl px-4 py-2.5 mb-4">
      <div className="flex items-center gap-2">
        <i className={`${cfg.icon} ${cfg.color} text-xs`} aria-hidden="true" />
        <span className={`font-display text-xs font-semibold ${cfg.color}`}>{cfg.text}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        onClick={() => setEnabled(!enabled)}
        className={`relative w-10 h-5 rounded-full transition-colors duration-200 ${enabled ? 'bg-[#60A945]' : 'bg-slate-300'}`}
        title={enabled ? 'Matikan auto-save' : 'Aktifkan auto-save'}
      >
        <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-200 ${enabled ? 'translate-x-5' : 'translate-x-0.5'}`} />
      </button>
    </div>
  );
}

/**
 * ProductFormLayout — Shared layout for all weather product form pages.
 * 
 * Renders: FormHeader → AutoSave bar → locked content wrapper → action buttons.
 * Modals should be rendered OUTSIDE this component by each page.
 */
export default function ProductFormLayout({
  // FormHeader props
  dateLabel,
  date,
  onDateChange,
  forecaster,
  onForecasterChange,
  onStartWork,
  isLocked,
  startLabel,

  // Auto-save (pass result from useAutoSave hook)
  autoSave,

  // Sesi form di browser (useFormSession): { restoredAt, label, onReset }
  session,

  // Actions
  onSave,
  onPreview,
  saveLabel,
  previewLabel,
  saveDisabled,

  // Customization
  extraActions,
  lockedClassName,
  fullWidth = false,
  compact = false,

  // Content
  children,
}) {
  const lockClass = lockedClassName || 'opacity-40 pointer-events-none';

  return (
    <main className={`${fullWidth ? 'w-full px-3 sm:px-4 mt-4' : 'container mx-auto mt-8 px-4'} pb-12 animate-fade-in-up`}>
      {/* Form Header */}
      <FormHeader
        dateLabel={dateLabel}
        date={date}
        onDateChange={onDateChange}
        forecaster={forecaster}
        onForecasterChange={onForecasterChange}
        onStartWork={onStartWork}
        isLocked={isLocked}
        startLabel={startLabel}
        compact={compact}
      />

      {/* Sesi dipulihkan */}
      {session && <SessionBanner restoredAt={session.restoredAt} label={session.label} onReset={session.onReset} />}

      {/* Auto-Save Indicator */}
      {autoSave && !isLocked && (
        <AutoSaveBar {...autoSave} />
      )}

      {/* Form Body — locked overlay */}
      <div className={`transition-all duration-300 ${isLocked ? lockClass : ''}`}>
        {children}

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-3 justify-end pb-10 mt-8">
          {extraActions}
          {onPreview && (
            <Button variant="primary" size="lg" icon="fas fa-eye" onClick={onPreview} disabled={isLocked}>
              {previewLabel || 'Preview & Unduh'}
            </Button>
          )}
          {onSave && (
            <Button variant="success" size="lg" icon="fas fa-save" onClick={onSave} disabled={isLocked || saveDisabled}>
              {saveLabel || 'Simpan'}
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}
