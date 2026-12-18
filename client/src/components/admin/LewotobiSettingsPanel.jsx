import React from 'react';
import { Mountain, Plus, Trash2 } from 'lucide-react';

// Pengaturan form Info Cuaca Lewotobi: daftar kecamatan per kabupaten, grup "Terdekat",
// kecamatan bawaan mode Normal, dan rekomendasi bawaan. Disimpan di productSettings.lewotobi.

const toLines = (arr) => (Array.isArray(arr) ? arr.join('\n') : '');
const fromLines = (text) => String(text || '').split('\n').map((s) => s.trim()).filter(Boolean);

const areaClass = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-[#1A499A] focus:outline-none focus:ring-2 focus:ring-[#1A499A]/15';
const labelClass = 'block font-display text-xs font-semibold text-slate-600 mb-1';

export default function LewotobiSettingsPanel({ currentSetting, updateProductSetting }) {
  const groups = Array.isArray(currentSetting.kecamatanGroups) ? currentSetting.kecamatanGroups : [];

  const setGroups = (next) => updateProductSetting('kecamatanGroups', next);
  const updateGroup = (i, patch) => setGroups(groups.map((g, idx) => (idx === i ? { ...g, ...patch } : g)));

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
      <div className="flex items-center gap-2">
        <Mountain size={16} className="text-[#1A499A]" />
        <h4 className="font-display text-sm font-bold text-[#182168]">Info Cuaca Lewotobi</h4>
      </div>
      <p className="text-xs text-slate-500">
        Satu kecamatan per baris. Daftar ini menjadi pilihan chip di form; forecaster tetap bisa mengetik kecamatan lain.
      </p>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {groups.map((g, i) => (
          <div key={i} className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-500">Kab.</span>
              <input
                value={g.kabupaten || ''}
                onChange={(e) => updateGroup(i, { kabupaten: e.target.value })}
                className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-700"
                aria-label="Nama kabupaten"
              />
              <button
                type="button"
                onClick={() => setGroups(groups.filter((_, idx) => idx !== i))}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                title="Hapus kabupaten"
              >
                <Trash2 size={13} />
              </button>
            </div>
            <textarea
              rows={8}
              value={toLines(g.kecamatan)}
              onChange={(e) => updateGroup(i, { kecamatan: fromLines(e.target.value) })}
              className={areaClass}
              aria-label={`Kecamatan Kab. ${g.kabupaten || ''}`}
            />
            <p className="text-[10.5px] text-slate-400">{(g.kecamatan || []).length} kecamatan</p>
          </div>
        ))}
        <button
          type="button"
          onClick={() => setGroups([...groups, { kabupaten: '', kecamatan: [] }])}
          className="flex min-h-[120px] items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-200 text-xs font-bold text-slate-500 hover:border-[#1A499A]/40 hover:text-[#1A499A]"
        >
          <Plus size={14} /> Tambah kabupaten
        </button>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <label className={labelClass} htmlFor="lw-nearest">Kecamatan terdekat (ditampilkan pertama)</label>
          <textarea id="lw-nearest" rows={5} value={toLines(currentSetting.nearest)}
            onChange={(e) => updateProductSetting('nearest', fromLines(e.target.value))} className={areaClass} />
        </div>
        <div>
          <label className={labelClass} htmlFor="lw-normal">Kecamatan bawaan mode Normal</label>
          <textarea id="lw-normal" rows={5} value={toLines(currentSetting.normalDefault)}
            onChange={(e) => updateProductSetting('normalDefault', fromLines(e.target.value))} className={areaClass} />
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <label className={labelClass} htmlFor="lw-rek-normal">Rekomendasi bawaan — Normal (satu poin per baris)</label>
          <textarea id="lw-rek-normal" rows={4} value={toLines(currentSetting.rekomendasiNormal)}
            onChange={(e) => updateProductSetting('rekomendasiNormal', fromLines(e.target.value))} className={areaClass} />
        </div>
        <div>
          <label className={labelClass} htmlFor="lw-rek-pd">Rekomendasi bawaan — Cuaca Buruk (satu poin per baris)</label>
          <textarea id="lw-rek-pd" rows={4} value={toLines(currentSetting.rekomendasiPd)}
            onChange={(e) => updateProductSetting('rekomendasiPd', fromLines(e.target.value))} className={areaClass} />
          <p className="mt-1 text-[10.5px] text-slate-400"><code>{'{LEVEL}'}</code> diganti WASPADA / SIAGA / AWAS sesuai intensitas.</p>
        </div>
      </div>
    </div>
  );
}
