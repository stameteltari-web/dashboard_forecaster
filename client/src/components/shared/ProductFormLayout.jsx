import React from 'react';
import FormHeader from './FormHeader';

/**
 * Auto-Save status indicator bar.
 */
function AutoSaveBar({ enabled, setEnabled, status, lastSaved, storageKey }) {
  const timeStr = lastSaved
    ? lastSaved.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : null;

  const statusConfig = {
    idle: { icon: 'fas fa-circle', color: 'text-slate-300', text: enabled ? 'Auto-save aktif' : 'Auto-save nonaktif' },
    saving: { icon: 'fas fa-spinner fa-spin', color: 'text-blue-500', text: 'Menyimpan...' },
    saved: { icon: 'fas fa-check-circle', color: 'text-emerald-500', text: `Tersimpan ${timeStr || ''}` },
    error: { icon: 'fas fa-exclamation-circle', color: 'text-red-500', text: 'Gagal auto-save' },
  };

  const cfg = statusConfig[status] || statusConfig.idle;

  return (
    <div className="flex items-center justify-between bg-slate-50/80 border border-slate-100 rounded-xl px-4 py-2 mb-4 transition-all">
      <div className="flex items-center gap-2">
        <i className={`${cfg.icon} ${cfg.color} text-xs`} />
        <span className={`text-[10px] font-bold ${cfg.color} uppercase tracking-wider`}>
          {cfg.text}
        </span>
      </div>
      <button
        type="button"
        onClick={() => setEnabled(!enabled)}
        className={`relative w-10 h-5 rounded-full transition-colors duration-200 ${
          enabled ? 'bg-emerald-500' : 'bg-slate-300'
        }`}
        title={enabled ? 'Matikan auto-save' : 'Aktifkan auto-save'}
      >
        <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-200 ${
          enabled ? 'translate-x-5' : 'translate-x-0.5'
        }`} />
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

  // Actions
  onSave,
  onPreview,
  saveLabel,
  previewLabel,
  saveDisabled,

  // Customization
  extraActions,
  lockedClassName,

  // Content
  children,
}) {
  const lockClass = lockedClassName || 'opacity-40 pointer-events-none';

  return (
    <main className="container mx-auto mt-8 px-4 pb-12 animate-fade-in-up">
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
      />

      {/* Auto-Save Indicator */}
      {autoSave && !isLocked && (
        <AutoSaveBar {...autoSave} />
      )}

      {/* Form Body — locked overlay */}
      <div className={`transition-all duration-300 ${isLocked ? lockClass : ''}`}>
        {children}

        {/* Action Buttons */}
        <div className="flex gap-4 justify-end pb-10 mt-8">
          {extraActions}
          {onPreview && (
            <button
              type="button"
              onClick={onPreview}
              className="bg-blue-600 text-white px-8 py-3.5 rounded-2xl font-bold shadow-lg transition transform hover:scale-105 active:scale-95 text-sm disabled:opacity-50"
              disabled={isLocked}
            >
              <i className="fas fa-eye mr-2" />
              {previewLabel || 'PREVIEW & DOWNLOAD'}
            </button>
          )}
          {onSave && (
            <button
              type="button"
              onClick={onSave}
              className="bg-emerald-600 text-white px-8 py-3.5 rounded-2xl font-bold shadow-lg transition transform hover:scale-105 active:scale-95 text-sm disabled:opacity-50"
              disabled={isLocked || saveDisabled}
            >
              <i className="fas fa-save mr-2" />
              {saveLabel || 'SIMPAN'}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
