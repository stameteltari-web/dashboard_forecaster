import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Button } from '@/components/form';

/**
 * Panel form dari sisi kanan untuk tambah/edit. Klik di luar panel tidak menutup, agar isian tidak hilang.
 * Render hanya saat terbuka: {open && <AdminFormPanel … />}.
 */
export default function AdminFormPanel({ title, subtitle, onClose, onSubmit, saving = false, submitLabel = 'Simpan', children }) {
  const formRef = useRef(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    const opener = document.activeElement;
    formRef.current?.querySelector('[data-panel-body] :is(input, select, textarea):not(:disabled)')?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      opener?.focus?.();
    };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[400] flex justify-end bg-[#182168]/40">
      <form
        ref={formRef}
        onSubmit={onSubmit}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex flex-col w-full max-w-md h-full bg-white shadow-2xl"
      >
        <header className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#E6E7E8]">
          <div className="min-w-0">
            <h3 className="font-display text-base font-semibold text-[#182168]">{title}</h3>
            {subtitle && <p className="text-[13px] text-slate-600 mt-0.5 truncate">{subtitle}</p>}
          </div>
          <Button variant="ghost" size="sm" icon={X} onClick={onClose} aria-label="Tutup panel" />
        </header>
        <div data-panel-body className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-4">{children}</div>
        <footer className="flex justify-end gap-2 px-5 py-4 border-t border-[#E6E7E8]">
          <Button variant="secondary" onClick={onClose}>Batal</Button>
          <Button type="submit" variant="success" icon="fas fa-save" loading={saving}>{submitLabel}</Button>
        </footer>
      </form>
    </div>,
    document.body
  );
}
