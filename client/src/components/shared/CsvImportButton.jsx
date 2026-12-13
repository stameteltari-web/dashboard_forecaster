import React, { useRef, useState } from 'react';
import { FileUp } from 'lucide-react';

const MAX_CSV_BYTES = 4 * 1024 * 1024;

/**
 * Tombol import file CSV (ekspor GTS). Isi file dibaca di browser lalu diteruskan ke onImport(csvText, fileName).
 * Dipakai halaman Database TAF & METAR; hanya ditampilkan untuk admin/superadmin.
 */
export default function CsvImportButton({ label = 'Import CSV', onImport, onError, disabled = false }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) {
      onError?.('Pilih file berformat .csv (ekspor GTS).');
      return;
    }
    if (file.size > MAX_CSV_BYTES) {
      onError?.('Ukuran file CSV maksimal 4 MB. Pecah ekspor GTS per rentang tanggal yang lebih pendek.');
      return;
    }
    setBusy(true);
    try {
      const text = await file.text();
      await onImport(text, file.name);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <input ref={inputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={disabled || busy}
        title="Khusus admin: import file CSV ekspor GTS"
        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#1A499A] text-[#1A499A] bg-white text-xs font-bold hover:bg-[#1A499A]/5 shadow-sm disabled:opacity-60"
      >
        <FileUp size={15} className={busy ? 'animate-pulse' : ''} />
        {busy ? 'Mengimpor...' : label}
      </button>
    </>
  );
}
