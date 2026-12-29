import React from 'react';
import { ModalWrapper } from '../Modals';
import { Button } from '../form';

const SentenceList = ({ items }) => (
  <ul className="mt-2 max-h-48 list-disc space-y-1 overflow-y-auto pl-5 text-sm text-ink">
    {items.map((item, i) => <li key={`${i}_${item.text}`} className="break-words">{item.text}</li>)}
  </ul>
);

/** Peringatan di kartu Dinamika Atmosfer bila ada kalimat "waspada". */
export function WaspadaBanner({ items, onMove, disabled }) {
  if (!items.length) return null;
  return (
    <div role="status" className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
      <p className="flex items-start gap-3 text-sm text-ink">
        <i className="fas fa-exclamation-triangle mt-0.5 text-amber-700" aria-hidden="true" />
        <span><b className="font-display font-semibold">Ada kata &quot;waspada&quot; di Dinamika Atmosfer.</b> Kalimat ini seharusnya di Himbauan:</span>
      </p>
      <SentenceList items={items} />
      <Button variant="warning" size="sm" icon="fas fa-arrow-right" className="mt-3" onClick={onMove} disabled={disabled}>
        Pindahkan ke Himbauan
      </Button>
    </div>
  );
}

/** Konfirmasi saat Simpan atau Preview bila kalimat "waspada" belum dipindahkan. */
export function WaspadaConfirmModal({ items, actionLabel, onMove, onSkip, onClose }) {
  return (
    <ModalWrapper isOpen onClose={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="waspada-title" className="w-full max-w-lg rounded-2xl bg-surface p-6 shadow-2xl">
        <h3 id="waspada-title" className="font-display text-lg font-semibold text-ink">Pindahkan ke Himbauan?</h3>
        <p className="mt-2 text-sm text-ink">Dinamika Atmosfer masih memuat kalimat &quot;waspada&quot; yang seharusnya di Himbauan:</p>
        <SentenceList items={items} />
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose}>Batal</Button>
          <Button variant="secondary" size="sm" onClick={onSkip}>{actionLabel} tanpa memindahkan</Button>
          <Button variant="warning" size="sm" icon="fas fa-arrow-right" onClick={onMove}>Pindahkan &amp; {actionLabel}</Button>
        </div>
      </div>
    </ModalWrapper>
  );
}
