import React from 'react';

const TONES = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  info: 'bg-[#4D99D3]/15 text-[#1A499A] border-[#4D99D3]/30',
  success: 'bg-[#8DC341]/20 text-[#3f7a2c] border-[#60A945]/30',
  warning: 'bg-[#FAC016]/25 text-[#7a5a00] border-[#FAC016]/50',
  orange: 'bg-[#F36821]/15 text-[#a8410c] border-[#F36821]/30',
  danger: 'bg-[#DD101A]/10 text-[#DD101A] border-[#DD101A]/30',
  navy: 'bg-[#182168] text-white border-[#182168]',
};

/** Badge/chip status. tone: neutral | info | success | warning | orange | danger | navy. */
export default function Badge({ tone = 'neutral', icon, className = '', children }) {
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-display text-xs font-semibold ${TONES[tone] || TONES.neutral} ${className}`}>
      {icon && <i className={icon} aria-hidden="true" />}
      {children}
    </span>
  );
}
