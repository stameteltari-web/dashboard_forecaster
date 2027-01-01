import React, { useState } from 'react';
import { Button } from '@/components/form';
import { nttMap, allKabupaten } from '@/utils/wilayahHelpers';

const PULAU = { Lainnya: 'Rote & Sabu' };
const gelap = (id) => ['lebat-sangat-lebat', 'sangat-lebat-ekstrem'].includes(id);
const gaya = (t) => ({ backgroundColor: t.warna, borderColor: t.warna, color: gelap(t.id) ? '#FFFFFF' : '#182168' });

/** Pilih tingkat, lalu klik kab/kota untuk mewarnainya. Klik lagi dengan tingkat yang sama = lepas. */
export default function TingkatWilayah({ tingkat, value, onChange }) {
  const [aktif, setAktif] = useState('sedang-lebat');
  const byId = Object.fromEntries(tingkat.map((t) => [t.id, t]));

  const warnai = (kabs) => {
    const next = { ...value };
    const lepas = kabs.every((k) => next[k] === aktif);
    kabs.forEach((k) => { if (lepas) delete next[k]; else next[k] = aktif; });
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tingkat hujan">
        {tingkat.map((t) => {
          const jumlah = allKabupaten.filter((k) => value[k] === t.id).length;
          return (
            <button key={t.id} type="button" onClick={() => setAktif(t.id)} aria-pressed={aktif === t.id}
              className={`inline-flex items-center gap-2 rounded-xl border-2 px-3 py-1.5 text-sm font-semibold transition ${aktif === t.id ? '' : 'bg-white text-[#182168]'}`}
              style={aktif === t.id ? gaya(t) : { borderColor: t.warna }}>
              {t.label}{jumlah > 0 && <span className="text-xs opacity-80">{jumlah}</span>}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => warnai(allKabupaten)}>Semua kab/kota</Button>
        {Object.keys(value).length > 0 && <Button variant="ghost" size="sm" icon="fas fa-eraser" onClick={() => onChange({})}>Kosongkan</Button>}
      </div>
      {Object.entries(nttMap).map(([pulau, kabs]) => (
        <div key={pulau} className="flex flex-col gap-1.5 sm:flex-row">
          <button type="button" onClick={() => warnai(kabs)} title="Warnai semua di kelompok ini"
            className="shrink-0 text-left sm:mt-1.5 sm:w-20 sm:self-start font-display text-xs font-semibold text-[#1A499A] hover:underline">
            {PULAU[pulau] || pulau}
          </button>
          <div className="flex min-w-0 flex-wrap gap-1.5">{kabs.map((k) => (
            <button key={k} type="button" onClick={() => warnai([k])} aria-pressed={Boolean(value[k])} title={byId[value[k]]?.label || 'Belum dipilih'}
              className={`rounded-full border px-3 py-1 text-sm font-semibold ${value[k] ? '' : 'border-[#E6E7E8] bg-white text-[#182168] hover:border-[#1A499A]/50'}`}
              style={byId[value[k]] ? gaya(byId[value[k]]) : undefined}>
              {k}
            </button>
          ))}</div>
        </div>
      ))}
    </div>
  );
}
