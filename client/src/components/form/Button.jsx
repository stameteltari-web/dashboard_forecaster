import React from 'react';
import Icon from './Icon';

const VARIANTS = {
  primary: 'bg-[#1A499A] text-white hover:bg-[#182168] shadow-sm',
  navy: 'bg-[#182168] text-white hover:bg-[#1A499A] shadow-sm',
  success: 'bg-[#60A945] text-white hover:bg-[#4e8f37] shadow-sm',
  warning: 'bg-[#FAC016] text-[#182168] hover:bg-[#e5ad06] shadow-sm',
  danger: 'bg-[#DD101A] text-white hover:bg-[#b80d16] shadow-sm',
  secondary: 'bg-white text-[#1A499A] border border-[#1A499A]/30 hover:bg-[#1A499A]/5',
  ghost: 'bg-transparent text-slate-600 hover:bg-slate-100',
};
const SIZES = {
  sm: 'px-3 py-1.5 text-xs gap-1.5 rounded-lg',
  md: 'px-4 py-2.5 text-sm gap-2 rounded-xl',
  lg: 'px-6 py-3 text-sm gap-2 rounded-xl',
};

/** Tombol seragam. variant: primary | navy | success | warning | danger | secondary | ghost. */
export default function Button({
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  loading = false,
  className = '',
  type = 'button',
  disabled,
  children,
  ...rest
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-display font-semibold transition active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${className}`}
      {...rest}
    >
      {loading ? <i className="fas fa-spinner fa-spin" aria-hidden="true" /> : <Icon icon={icon} size={size === 'sm' ? 14 : 16} />}
      {children}
      {iconRight && !loading && <Icon icon={iconRight} size={size === 'sm' ? 14 : 16} />}
    </button>
  );
}
