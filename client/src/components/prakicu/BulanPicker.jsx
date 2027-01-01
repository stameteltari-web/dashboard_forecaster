import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { fieldClass } from '@/components/form';
import { BULAN } from '@/utils/prakicuHelpers';

const TAHUN_AWAL = 2024;

/** Pilih bulan + tahun. value & onChange memakai 'YYYY-MM'; max = bulan berjalan. tahunAwal opsional. */
export default function BulanPicker({ value, onChange, max, tahunAwal = TAHUN_AWAL }) {
  const [y, m] = value.split('-').map(Number);
  const set = (year, month) => {
    const next = `${year}-${String(month).padStart(2, '0')}`;
    onChange(next > max ? max : next);
  };
  const geser = (n) => {
    const t = new Date(Date.UTC(y, m - 1 + n, 1));
    set(t.getUTCFullYear(), t.getUTCMonth() + 1);
  };
  const tombol = 'p-2 rounded-lg text-[#1A499A] hover:bg-[#1A499A]/10 disabled:opacity-40 disabled:cursor-not-allowed';
  const tahunAkhir = Number(max.slice(0, 4));
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" className={tombol} aria-label="Bulan sebelumnya" disabled={value <= `${tahunAwal}-01`} onClick={() => geser(-1)}><ChevronLeft size={18} /></button>
      <select aria-label="Bulan" className={fieldClass({ size: 'sm', className: '!w-32' })} value={m} onChange={(e) => set(y, Number(e.target.value))}>
        {BULAN.map((b, i) => <option key={b} value={i + 1} disabled={y === tahunAkhir && i + 1 > Number(max.slice(5, 7))}>{b}</option>)}
      </select>
      <select aria-label="Tahun" className={fieldClass({ size: 'sm', className: '!w-24' })} value={y} onChange={(e) => set(Number(e.target.value), m)}>
        {Array.from({ length: tahunAkhir - tahunAwal + 1 }, (_, i) => tahunAkhir - i).map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
      <button type="button" className={tombol} aria-label="Bulan berikutnya" disabled={value >= max} onClick={() => geser(1)}><ChevronRight size={18} /></button>
    </div>
  );
}
