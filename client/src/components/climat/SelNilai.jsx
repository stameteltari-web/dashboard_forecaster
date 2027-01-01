import React, { useState } from 'react';
import { bacaSel } from '@/utils/climatHelpers';

/** Isian angka: tersimpan saat keluar dari sel atau Enter. Kosong = kembali ke hitungan, "/" = tidak ada data. */
export default function SelNilai({ teks, param, dikoreksi, nonaktif, onUbah, label, title, className = '', ...rest }) {
  const [draf, setDraf] = useState(null);
  const salah = draf !== null && bacaSel(draf, param).salah;
  const selesai = () => {
    if (draf === null || salah) return;
    if (draf.trim() !== teks) onUbah(bacaSel(draf, param));
    setDraf(null);
  };
  return (
    <input
      aria-label={label}
      aria-invalid={salah || undefined}
      title={salah ? `Isi angka ${param.min} sampai ${param.max} ${param.satuan}, atau / bila tidak ada data` : title}
      inputMode="decimal"
      autoComplete="off"
      disabled={nonaktif}
      value={draf ?? teks}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setDraf(e.target.value)}
      onBlur={selesai}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setDraf(null);
        if (e.key === 'Enter') selesai();
      }}
      className={`rounded-lg border px-1.5 py-1 text-center text-[13px] font-semibold tabular-nums text-[#182168] outline-none focus:border-[#1A499A] focus:ring-2 focus:ring-[#1A499A]/20 ${
        salah ? 'border-[#DD101A] !bg-red-50' : dikoreksi ? 'border-amber-400 !bg-amber-50' : 'border-[#E6E7E8] bg-white'
      } ${className}`}
      {...rest}
    />
  );
}
