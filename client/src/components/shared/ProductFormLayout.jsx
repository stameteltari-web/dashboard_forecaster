import React from 'react';
import FormHeader from './FormHeader';
import { Button, EditPresenceBanner, SessionBanner } from '../form';

/**
 * ProductFormLayout — Shared layout for all weather product form pages.
 * 
 * Renders: FormHeader sticky ringkas (tanggal, forecaster, Mulai Kerja, status, auto-save,
 * slot `headerExtra`, tombol Preview & Simpan) → banner sesi → isi (terkunci bila isLocked).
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

  // Peringatan edit bersamaan: props EditPresenceBanner, { presence: useEditPresence(), onReload, … }
  editPresence,

  // Actions
  onSave,
  onPreview,
  saveLabel,
  previewLabel,
  saveDisabled,

  // Customization
  extraActions,
  headerExtra,
  lockedClassName,
  fullWidth = false,

  // Content
  children,
}) {
  const lockClass = lockedClassName || 'opacity-40 pointer-events-none';

  return (
    <main className={`${fullWidth ? 'w-full px-3 sm:px-4 mt-4' : 'container mx-auto mt-8 px-4'} pb-16 animate-fade-in-up`}>
      {/* Header sticky ringkas: identitas + status + aksi */}
      <FormHeader
        dateLabel={dateLabel}
        date={date}
        onDateChange={onDateChange}
        forecaster={forecaster}
        onForecasterChange={onForecasterChange}
        onStartWork={onStartWork}
        isLocked={isLocked}
        startLabel={startLabel}
        autoSave={autoSave}
        extra={headerExtra}
        actions={(extraActions || onPreview || onSave) && (
          <>
            {extraActions}
            {onPreview && (
              <Button variant="primary" size="sm" icon="fas fa-eye" onClick={onPreview} disabled={isLocked}>
                {previewLabel || 'Preview & Unduh'}
              </Button>
            )}
            {onSave && (
              <Button variant="success" size="sm" icon="fas fa-save" onClick={onSave} disabled={isLocked || saveDisabled}>
                {saveLabel || 'Simpan'}
              </Button>
            )}
          </>
        )}
      />

      {/* Sesi dipulihkan */}
      {session && <SessionBanner restoredAt={session.restoredAt} label={session.label} onReset={session.onReset} />}

      {editPresence && <EditPresenceBanner {...editPresence} />}

      {/* Form Body — locked overlay */}
      <div className={`transition-all duration-300 ${isLocked ? lockClass : ''}`}>
        {children}

      </div>
    </main>
  );
}
