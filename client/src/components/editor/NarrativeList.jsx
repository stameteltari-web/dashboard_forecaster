import React from 'react';
import RichTextEditor from './RichTextEditor';

export default function NarrativeList({ points, onChange, disabled, accentColor = 'blue', onOpenTemplate }) {
  const addPoint = (html = '') => {
    const newPoint = { id: `pt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, html };
    onChange([...points, newPoint]);
  };

  const removePoint = (id) => {
    onChange(points.filter(p => p.id !== id));
  };

  const updatePoint = (id, html) => {
    onChange(points.map(p => p.id === id ? { ...p, html } : p));
  };

  const splitPoint = (id, htmlAfter) => {
    const currentIndex = points.findIndex(p => p.id === id);
    const newPoint = { 
      id: `pt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, 
      html: htmlAfter 
    };
    
    const nextPoints = [...points];
    nextPoints.splice(currentIndex + 1, 0, newPoint);
    onChange(nextPoints);
  };

  const colors = {
    blue: { dot: 'bg-blue-500', btn: 'text-blue-600', template: 'bg-blue-600' },
    amber: { dot: 'bg-amber-500', btn: 'text-amber-600', template: 'bg-amber-500' },
    indigo: { dot: 'bg-indigo-500', btn: 'text-indigo-600', template: 'bg-indigo-600' },
    red: { dot: 'bg-red-500', btn: 'text-red-600', template: 'bg-red-600' },
  };

  const c = colors[accentColor] || colors.blue;

  return (
    <div>
      <ul className="space-y-2 p-3 bg-slate-50 rounded-xl min-h-[80px]">
        {points.length === 0 && (
          <li className="text-xs text-slate-300 italic p-2">Belum ada poin. Klik "+ Tambah Poin" atau "CARI TEMPLATE".</li>
        )}
        {points.map((pt) => (
          <li
            key={pt.id}
            className="flex gap-2 items-start bg-white p-2.5 rounded-xl border text-xs group shadow-sm transition hover:border-blue-300"
          >
            <div className={`w-1.5 h-1.5 ${c.dot} rounded-full flex-shrink-0 mt-2 ml-1`} />
            <div className="flex-1 min-w-0">
              <RichTextEditor
                value={pt.html}
                onChange={(html) => updatePoint(pt.id, html)}
                onSplit={(htmlAfter) => splitPoint(pt.id, htmlAfter)}
                disabled={disabled}
                placeholder="Ketik narasi..."
              />
            </div>
            <button
              type="button"
              onClick={() => removePoint(pt.id)}
              className="w-6 h-6 flex items-center justify-center text-slate-300 hover:text-red-500 transition opacity-0 group-hover:opacity-100 flex-shrink-0"
              title="Hapus poin"
            >
              <i className="fas fa-times-circle text-sm" />
            </button>
          </li>
        ))}
      </ul>

      <div className="flex items-center gap-2 mt-2">
        <button
          type="button"
          onClick={() => addPoint()}
          disabled={disabled}
          className={`text-[10px] ${c.btn} font-bold disabled:opacity-50 hover:underline`}
        >
          + Tambah Poin
        </button>
        {onOpenTemplate && (
          <button
            type="button"
            onClick={onOpenTemplate}
            disabled={disabled}
            className={`${c.template} text-white px-3 py-1 rounded-lg text-[10px] font-bold shadow-md disabled:opacity-50 hover:opacity-90 transition`}
          >
            CARI TEMPLATE
          </button>
        )}
      </div>
    </div>
  );
}
