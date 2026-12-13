import React from 'react';
import { LABEL_CLASS } from './styles';

/** Label + input + petunjuk/error. Bungkus satu input. */
export default function Field({ label, htmlFor, hint, error, required, className = '', children }) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={htmlFor} className={LABEL_CLASS}>
          {label}
          {required && <span className="text-[#DD101A] ml-0.5">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="mt-1 text-xs font-semibold text-[#DD101A]">{error}</p>
      ) : hint ? (
        <p className="mt-1 text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}
