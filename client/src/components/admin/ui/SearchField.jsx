import React from 'react';
import { Search } from 'lucide-react';
import { fieldClass } from '@/components/form';

/** Kotak pencarian seragam. onChange menerima teks. */
export default function SearchField({ value, onChange, placeholder = 'Cari...', className = '' }) {
  return (
    <div className={`relative ${className}`}>
      <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className={fieldClass({ size: 'sm', className: '!pl-9' })}
      />
    </div>
  );
}
