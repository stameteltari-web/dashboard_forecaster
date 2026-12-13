import React, { useState } from 'react';
import { Button, fieldClass, PANEL_CLASS } from '../form';

const AMOUNTS = ['FEW', 'SCT', 'BKN', 'OVC'];
const TYPES = ['CB', 'TCU'];
const SEPARATOR = ' - ';

function chipClass(active) {
  return `px-3 py-1 rounded-full border font-display text-xs font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed ${
    active
      ? 'bg-[#1A499A] text-white border-[#1A499A]'
      : 'bg-white text-slate-600 border-[#E6E7E8] hover:border-[#1A499A]/40 hover:text-[#182168]'
  }`;
}

/** Bentuk satu lapisan, mis. "FEW 1800 FT" atau "FEW CB 1300 FT". */
function buildCloudLayer(amount, height, type) {
  return [amount, type, `${height} FT`].filter(Boolean).join(' ');
}

/** Hapus lapisan terakhir (dipisah " - ") dari teks awan. */
function removeLastCloudLayer(text) {
  const parts = (text || '').split(/\s+-\s+/).map(s => s.trim()).filter(Boolean);
  parts.pop();
  return parts.join(SEPARATOR);
}

/**
 * Pembuat sandi awan: pilih jumlah (FEW/SCT/BKN/OVC), tinggi (ft), CB/TCU opsional,
 * lalu Tambah → lapisan ditambahkan ke teks field `awan`. Teks tetap bisa diedit manual.
 */
export default function CloudCodeBuilder({ value, onChange, disabled }) {
  const [amount, setAmount] = useState('');
  const [height, setHeight] = useState('');
  const [type, setType] = useState('');

  const heightNum = Number(height);
  const canAdd = !disabled && amount && height !== '' && Number.isFinite(heightNum) && heightNum >= 0;

  const handleAdd = () => {
    if (!canAdd) return;
    const layer = buildCloudLayer(amount, Math.round(heightNum), type);
    const current = (value || '').trim();
    onChange(current ? `${current}${SEPARATOR}${layer}` : layer);
    setHeight('');
    setType('');
  };

  const handleRemoveLast = () => {
    if (disabled || !(value || '').trim()) return;
    onChange(removeLastCloudLayer(value));
  };

  return (
    <div className={`${PANEL_CLASS} mt-2 p-3 space-y-2.5`}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-display text-xs font-semibold text-slate-600 mr-1">Jumlah</span>
        {AMOUNTS.map(a => (
          <button
            key={a}
            type="button"
            disabled={disabled}
            aria-pressed={amount === a}
            onClick={() => setAmount(prev => (prev === a ? '' : a))}
            className={chipClass(amount === a)}
          >
            {a}
          </button>
        ))}
        <span className="w-px h-5 bg-[#E6E7E8] mx-1" aria-hidden="true" />
        {TYPES.map(t => (
          <button
            key={t}
            type="button"
            disabled={disabled}
            aria-pressed={type === t}
            onClick={() => setType(prev => (prev === t ? '' : t))}
            className={chipClass(type === t)}
            title="Opsional"
          >
            {t}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 flex-1 min-w-[120px]">
          <input
            type="number"
            min="0"
            step="100"
            inputMode="numeric"
            placeholder="Tinggi"
            aria-label="Tinggi dasar awan (ft)"
            value={height}
            disabled={disabled}
            onChange={e => setHeight(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAdd(); } }}
            className={fieldClass({ size: 'sm' })}
          />
          <span className="font-display text-xs font-semibold text-slate-600">ft</span>
        </div>
        <Button variant="primary" size="sm" icon="fas fa-plus" onClick={handleAdd} disabled={!canAdd}>
          Tambah
        </Button>
        <Button
          variant="ghost"
          size="sm"
          icon="fas fa-backspace"
          onClick={handleRemoveLast}
          disabled={disabled || !(value || '').trim()}
          title="Hapus lapisan terakhir"
        >
          Hapus Terakhir
        </Button>
      </div>
    </div>
  );
}
