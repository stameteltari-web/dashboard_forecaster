import React from 'react';

/** Ikon: komponen lucide (`icon={Save}`) atau kelas Font Awesome (`icon="fas fa-save"`). */
export default function Icon({ icon, size = 16, className = '' }) {
  if (!icon) return null;
  if (typeof icon === 'string') return <i className={`${icon} ${className}`} aria-hidden="true" />;
  const Cmp = icon;
  return <Cmp size={size} className={className} aria-hidden="true" />;
}
