import React from 'react';

const POSITION_CLASSES = {
  'top-right': '-top-6 -right-6',
  'top-left': '-top-6 -left-6',
  'bottom-right': '-bottom-6 -right-6',
  'bottom-left': '-bottom-6 -left-6',
  'center-right': 'top-1/2 -translate-y-1/2 -right-8',
};

const SIZE_CLASSES = {
  xs: 'w-20 h-20',
  sm: 'w-28 h-28',
  md: 'w-40 h-40',
  lg: 'w-56 h-56',
};

/**
 * Komponen dekoratif supergrafis geometris BMKG (/supergraphic.png).
 * Dipasang di sudut container dengan pointer-events-none dan opasitas rendah
 * agar tidak mengganggu keterbacaan teks, form, maupun tabel.
 */
export default function SupergraphicPattern({
  position = 'bottom-right',
  size = 'md',
  variant = 'light',
  opacity,
  className = '',
}) {
  const posClass = POSITION_CLASSES[position] || POSITION_CLASSES['bottom-right'];
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const resolvedOpacity = opacity !== undefined ? opacity : variant === 'dark' ? 0.08 : 0.055;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none absolute z-0 overflow-hidden ${posClass} ${sizeClass} ${className}`}
      style={{ opacity: resolvedOpacity }}
    >
      <img
        src="/supergraphic.png"
        alt=""
        draggable={false}
        className={`w-full h-full object-contain ${
          variant === 'dark' ? 'brightness-0 invert' : ''
        }`}
      />
    </div>
  );
}
