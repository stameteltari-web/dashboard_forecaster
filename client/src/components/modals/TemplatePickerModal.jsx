import React, { useState, useMemo, useEffect } from 'react';
import { ModalWrapper } from '../Modals';
import { useApp } from '../../context/AppContext';
import { cleanTemplateHtml } from '../../utils/narrativeText';
import api from '@/api/client';

const plainText = (html) => String(html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

function formatTgl(tglId) {
  const d = new Date(`${tglId}T00:00:00`);
  if (Number.isNaN(d.getTime())) return tglId;
  return d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

/**
 * Modal Cari Template.
 * recent (opsional): { product: 'daily'|'weekly'|'bandara', field, excludeDate } — tampilkan poin
 * field yang sama dari 1–3 input tersimpan terakhir (jumlah diatur di Admin → Produk Dashboard).
 */
export default function TemplatePickerModal({ isOpen, onClose, category, onSelect, recent }) {
  const { templates } = useApp();
  const [search, setSearch] = useState('');
  const [recentState, setRecentState] = useState({ loading: false, items: [], error: '' });

  const recentProduct = recent?.product;
  const recentExclude = recent?.excludeDate || '';
  useEffect(() => {
    if (!isOpen || !recentProduct) return undefined;
    let cancelled = false;
    setRecentState({ loading: true, items: [], error: '' });
    api.getRecentInputs(recentProduct, recentExclude)
      .then((res) => { if (!cancelled) setRecentState({ loading: false, items: res?.items || [], error: '' }); })
      .catch((err) => { if (!cancelled) setRecentState({ loading: false, items: [], error: err.message || 'Gagal memuat input terakhir' }); });
    return () => { cancelled = true; };
  }, [isOpen, recentProduct, recentExclude]);

  const recentGroups = useMemo(() => {
    const field = recent?.field;
    if (!field) return [];
    const q = search.trim().toLowerCase();
    return recentState.items
      .map((g) => ({
        ...g,
        points: (g.fields?.[field] || []).filter((html) => !q || plainText(html).toLowerCase().includes(q)),
      }))
      .filter((g) => g.points.length > 0);
  }, [recentState.items, recent?.field, search]);

  const filtered = useMemo(() => {
    if (!templates || templates.length === 0) return [];
    let list = templates;
    if (category) {
      const targetCat = category.toLowerCase().replace(/\s+/g, '');
      list = list.filter(t =>
        (t.category || '').toLowerCase().replace(/\s+/g, '').includes(targetCat)
      );
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(t => (t.text || '').toLowerCase().includes(q));
    }
    return list;
  }, [templates, category, search]);

  const handleSelect = (template) => {
    if (onSelect) onSelect(cleanTemplateHtml(template.text || template.content));
    setSearch('');
    onClose();
  };

  if (!isOpen) return null;

  return (
    <ModalWrapper isOpen={isOpen} onClose={onClose} zIndex="z-[20000]" overlayClass="bg-slate-900/70">
      <div className="bg-white rounded-2xl w-full max-w-xl shadow-2xl p-6 animate-drop-in">
        <div className="flex justify-between items-center mb-4 border-b pb-3">
          <h3 className="font-display font-bold text-slate-700 uppercase text-sm tracking-wide flex items-center gap-2">
            <i className="fas fa-search text-blue-500" />
            Cari Template
          </h3>
          <button
            onClick={() => { setSearch(''); onClose(); }}
            className="text-slate-500 text-2xl hover:text-red-500 transition"
          >
            <i className="fas fa-times-circle" />
          </button>
        </div>

        {category && (
          <div className="mb-3">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">Kategori: </span>
            <span className="px-2 py-0.5 bg-blue-50 text-blue-600 text-xs font-bold rounded-full border border-blue-100">
              {category}
            </span>
          </div>
        )}

        <input
          type="text"
          placeholder="Ketik kata kunci..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full border-2 border-[#E6E7E8] p-3 rounded-2xl mb-4 outline-none focus:border-blue-500 font-medium text-sm transition"
          autoFocus
        />

        <div className="space-y-1 max-h-[60vh] overflow-y-auto pr-2 custom-scrollbar">
          {recentProduct && (recentState.loading || recentState.error || recentGroups.length > 0) && (
            <div className="mb-3 pb-3 border-b border-[#E6E7E8]">
              <div className="font-display text-xs font-semibold text-[#182168] flex items-center gap-1.5 mb-2">
                <i className="fas fa-history text-[#4D99D3]" aria-hidden="true" /> Input Terakhir
              </div>
              {recentState.loading && (
                <div className="text-xs text-slate-500 py-2"><i className="fas fa-spinner fa-spin mr-1.5" aria-hidden="true" />Memuat input terakhir…</div>
              )}
              {recentState.error && !recentState.loading && (
                <div className="text-xs text-[#DD101A] py-2">{recentState.error}</div>
              )}
              <div className="space-y-2">
                {recentGroups.map((g) => (
                  <div key={g.tglId} className="rounded-xl border border-[#E6E7E8] bg-[#F5F7FA] p-2">
                    <div className="text-xs text-slate-600 px-1 pb-1.5 flex flex-wrap gap-x-1.5">
                      <span className="font-display font-semibold text-[#1A499A]">{formatTgl(g.tglId)}</span>
                      {g.forecaster && <span>· {g.forecaster}</span>}
                    </div>
                    {g.points.map((html, i) => (
                      <button
                        type="button"
                        key={`${g.tglId}_${i}`}
                        onClick={() => handleSelect({ text: html })}
                        className="block w-full text-left text-sm p-2.5 rounded-lg bg-white border border-transparent hover:border-[#4D99D3] hover:bg-[#4D99D3]/5 transition text-[#182168] leading-relaxed mb-1 last:mb-0"
                      >
                        <span dangerouslySetInnerHTML={{ __html: cleanTemplateHtml(html) }} />
                      </button>
                    ))}
                  </div>
                ))}
              </div>
              <div className="font-display text-xs font-semibold text-[#182168] flex items-center gap-1.5 mt-3">
                <i className="fas fa-bookmark text-[#4D99D3]" aria-hidden="true" /> Template
              </div>
            </div>
          )}
          {filtered.length === 0 ? (
            <div className="text-center text-slate-500 italic text-xs py-8">
              {search ? 'Tidak ada template yang cocok' : 'Belum ada template di kategori ini'}
            </div>
          ) : (
            filtered.map((t, i) => (
              <div
                key={t.id || i}
                onClick={() => handleSelect(t)}
                className="text-xs p-3 hover:bg-blue-50 cursor-pointer border-b border-slate-50 rounded-lg transition text-slate-700 font-medium leading-relaxed"
              >
                <span dangerouslySetInnerHTML={{ __html: cleanTemplateHtml(t.text || t.content) }} />
              </div>
            ))
          )}
        </div>
      </div>
    </ModalWrapper>
  );
}
