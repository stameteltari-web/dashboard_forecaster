import React, { useEffect, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { Badge, Button } from '@/components/form';
import api from '@/api/client';
import { STYLE_SOURCES } from './constants';

/** Riwayat versi slide: lihat preview versi lama, lalu pulihkan. */
export default function VersionDrawer({ slideId, formId, theme, isDirty, onRestored, onClose }) {
  const [versions, setVersions] = useState(null);
  const [error, setError] = useState('');
  const [chosen, setChosen] = useState(null);
  const [html, setHtml] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    api.getInfographicVersions(slideId)
      .then((res) => { if (alive) setVersions(res.data); })
      .catch((err) => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, [slideId]);

  const view = async (v) => {
    setChosen(v);
    setHtml('');
    setError('');
    try {
      const { data } = await api.getInfographicVersion(slideId, v.id);
      const res = await api.previewInfographicEjs({ ejsContent: data.ejs_content, dummyData: data.dummy_data_json, formId, theme });
      if (res.ok) setHtml(res.html); else setError(res.error?.message || 'Versi ini tidak bisa dirender.');
    } catch (err) {
      setError(err.message);
    }
  };
  const restore = async () => {
    setBusy(true);
    try {
      const res = await api.restoreInfographicVersion(slideId, chosen.id);
      onRestored(res.data, chosen.versionNo);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-[#182168]/40 flex justify-end" role="dialog" aria-modal="true" aria-label="Riwayat versi">
      <div className="bg-white w-full max-w-3xl h-full flex flex-col shadow-xl">
        <div className="flex items-center justify-between px-5 py-3 border-b border-[#E6E7E8]">
          <div><h2 className="text-base font-semibold text-[#182168]">Riwayat versi</h2><p className="text-xs text-slate-600">20 versi terakhir disimpan per slide.</p></div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"><X size={18} /></button>
        </div>
        {error && <p role="alert" className="mx-5 mt-3 rounded-xl bg-[#DD101A]/10 text-[#DD101A] text-sm px-3 py-2">{error}</p>}
        <div className="flex-1 min-h-0 grid grid-cols-[260px_1fr]">
          <ul className="overflow-y-auto border-r border-[#E6E7E8] p-3 space-y-1.5">
            {versions === null && !error && <li className="text-sm text-slate-600 p-2">Memuat…</li>}
            {versions?.length === 0 && <li className="text-sm text-slate-600 p-2">Belum ada riwayat. Versi tercatat sejak slide ini disimpan berikutnya.</li>}
            {versions?.map((v) => (
              <li key={v.id}>
                <button type="button" onClick={() => view(v)} className={`w-full text-left rounded-xl border px-3 py-2 ${chosen?.id === v.id ? 'border-[#1A499A] bg-[#4D99D3]/15' : 'border-[#E6E7E8] hover:border-[#1A499A]'}`}>
                  <span className="flex items-center justify-between gap-2 text-sm font-semibold text-[#182168]">Versi {v.versionNo}{v.isCurrent && <Badge tone="success">Terbaru</Badge>}</span>
                  <span className="block text-xs text-slate-600 mt-0.5">{new Date(v.createdAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                  <span className="block text-xs text-slate-600">{STYLE_SOURCES[v.source] || v.source}{v.userName ? ` · ${v.userName}` : ''}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="min-w-0 flex flex-col items-center gap-3 p-4 bg-slate-100 overflow-y-auto">
            {!chosen ? <p className="text-sm text-slate-600 mt-10">Pilih versi untuk melihat tampilannya.</p> : (
              <>
                <div className="relative overflow-hidden bg-white shadow-lg shrink-0" style={{ width: 400, height: 500 }}>
                  {html && <iframe title={`Preview versi ${chosen.versionNo}`} sandbox="" srcDoc={html} style={{ width: 1080, height: 1350, border: 'none', transform: `scale(${400 / 1080})`, transformOrigin: 'top left' }} />}
                </div>
                {!chosen.isCurrent && (
                  <>
                    {isDirty && <p className="text-xs text-[#7a5a00] bg-[#FAC016]/20 rounded-lg px-3 py-2">Perubahan yang belum disimpan akan hilang bila versi ini dipulihkan.</p>}
                    <Button icon={RotateCcw} loading={busy} onClick={restore}>Pulihkan versi {chosen.versionNo}</Button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
