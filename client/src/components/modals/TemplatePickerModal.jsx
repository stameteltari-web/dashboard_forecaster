import React, { useState, useMemo } from 'react';
import { ModalWrapper } from '../Modals';
import { useApp } from '../../context/AppContext';
import { sanitizeHtml } from '../../utils/sanitizeHtml';

export default function TemplatePickerModal({ isOpen, onClose, category, onSelect }) {
  const { templates } = useApp();
  const [search, setSearch] = useState('');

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
    if (onSelect) onSelect(template.text || template.content || '');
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

        <div className="space-y-1 max-h-72 overflow-y-auto pr-2 custom-scrollbar">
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
                <span dangerouslySetInnerHTML={{ __html: sanitizeHtml(t.text || t.content || '') }} />
              </div>
            ))
          )}
        </div>
      </div>
    </ModalWrapper>
  );
}
