import React from 'react';
import { useApp } from '../../context/AppContext';
import SupergraphicPattern from './SupergraphicPattern';
import { Field, Button, Badge, fieldClass, CARD_CLASS } from '../form';

/**
 * Shared form header for all weather product pages.
 * Renders: Date input, Forecaster selector, Start Work button, Lock status.
 * Gaya mengikuti skill bmkg-form-ui.
 */
export default function FormHeader({
  dateLabel = 'Tanggal',
  date,
  onDateChange,
  forecaster,
  onForecasterChange,
  onStartWork,
  isLocked,
  startLabel,
  compact = false,
}) {
  const { forecasters } = useApp();
  const size = compact ? 'sm' : 'md';

  return (
    <div className={`${CARD_CLASS} overflow-hidden grid grid-cols-1 md:grid-cols-3 items-end ${compact ? 'p-4 mb-4 gap-3' : 'p-5 mb-6 gap-5'}`}>
      <SupergraphicPattern position="top-right" size="xs" variant="light" opacity={0.04} />

      <Field label={dateLabel} htmlFor="form-header-date" className="relative z-10">
        <input
          id="form-header-date"
          type="date"
          value={date}
          onChange={(e) => onDateChange(e.target.value)}
          className={fieldClass({ size })}
        />
      </Field>

      <Field label="Forecaster On Duty" htmlFor="form-header-forecaster" className="relative z-10">
        <select
          id="form-header-forecaster"
          value={forecaster}
          onChange={(e) => onForecasterChange(e.target.value)}
          className={fieldClass({ size })}
        >
          <option value="" disabled>Pilih nama…</option>
          {forecasters.map((f) => (
            <option key={f.name} value={f.name}>{f.name}</option>
          ))}
        </select>
      </Field>

      <div className="relative z-10 flex items-center gap-2">
        <Button variant="navy" size={size} icon="fas fa-play text-[#FAC016]" onClick={onStartWork} className="flex-1">
          {startLabel || (isLocked ? 'Mulai Kerja' : 'Ganti Data')}
        </Button>
        <Badge tone={isLocked ? 'neutral' : 'success'} icon={`fas fa-${isLocked ? 'lock' : 'unlock'}`} className="py-1.5">
          {isLocked ? 'Terkunci' : 'Terbuka'}
        </Badge>
      </div>
    </div>
  );
}
