import React from 'react';

/** Kode shift dengan warna dari master shift (Admin → Jadwal Dinas). */
export default function ShiftChip({ code, codes = [], className = '' }) {
  const sc = codes.find((c) => c.code === String(code).split('/')[0]);
  return (
    <span
      title={sc?.name}
      style={sc ? { backgroundColor: sc.color_hex, color: sc.text_color_hex } : undefined}
      className={`inline-block rounded-md border border-line px-2 py-0.5 text-center font-display text-xs font-semibold ${className}`}
    >
      {code}
    </span>
  );
}
