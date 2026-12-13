// Token kelas UI form — skill .claude/skills/bmkg-form-ui. Warna dari key visual BMKG.
// Dipakai lewat komponen di folder ini; halaman boleh memakai konstanta ini langsung untuk elemen khusus.

/** Kelas input/select/textarea. size: 'sm' | 'md'. mono untuk sandi TAF/METAR/ICAO. */
export function fieldClass({ size = 'md', mono = false, invalid = false, className = '' } = {}) {
  return [
    'w-full rounded-xl border bg-white text-[#182168] outline-none transition',
    'placeholder:text-slate-400 focus:border-[#1A499A] focus:ring-2 focus:ring-[#1A499A]/15',
    'disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500',
    size === 'sm' ? 'px-3 py-1.5 text-[13px]' : 'px-3.5 py-2.5 text-sm',
    mono ? 'font-mono font-semibold' : 'font-semibold',
    invalid ? 'border-[#DD101A]' : 'border-[#E6E7E8]',
    className,
  ].join(' ');
}

/** Label field: Poppins 12px, kontras cukup (slate-600). */
export const LABEL_CLASS = 'block font-display text-xs font-semibold text-slate-600 mb-1.5';

/** Card section. */
export const CARD_CLASS = 'relative bg-white rounded-2xl border border-[#E6E7E8] shadow-sm';

/** Sub-panel di dalam card (pengganti bg-slate-50 ad-hoc). */
export const PANEL_CLASS = 'rounded-xl border border-[#E6E7E8] bg-[#F5F7FA]';

/** Judul card. */
export const CARD_TITLE_CLASS = 'font-display text-base font-semibold text-[#182168] leading-tight';

export const TONES = {
  default: { bar: 'bg-[#1A499A]', icon: 'bg-[#1A499A]/10 text-[#1A499A]' },
  info: { bar: 'bg-[#4D99D3]', icon: 'bg-[#4D99D3]/15 text-[#1A499A]' },
  success: { bar: 'bg-[#60A945]', icon: 'bg-[#8DC341]/20 text-[#3f7a2c]' },
  warning: { bar: 'bg-[#FAC016]', icon: 'bg-[#FAC016]/25 text-[#7a5a00]' },
  danger: { bar: 'bg-[#DD101A]', icon: 'bg-[#DD101A]/10 text-[#DD101A]' },
};
