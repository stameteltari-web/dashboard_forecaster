import React, { useEffect, useMemo, useState } from 'react';
import { ImagePlus, Plus, RotateCcw, Save, Trash2, ArrowUp, ArrowDown, FlaskConical } from 'lucide-react';
import api from '@/api/client';

// Aturan deteksi gambar fenomena pada slide Dinamika/Berita Atmosfer infografis (Harian & Mingguan).
// Poin yang menyebut kata kunci → dashboard meminta upload gambar fenomena itu (bila sumbernya manual).
// Disimpan di productSettings.<form>.phenomenonRules; null = pakai bawaan server.
// Pencocokan sama dengan server (utils/infographicDataEnricher.js → ruleMatchesText).

const toLines = (arr) => (Array.isArray(arr) ? arr.join('\n') : '');
const fromLines = (text) => String(text || '').split('\n').map((s) => s.trim()).filter(Boolean);

const escapeRegExp = (t) => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function phraseRegex(phrase) {
  const body = String(phrase || '').trim().toLowerCase().split(/[\s-]+/).filter(Boolean).map(escapeRegExp).join('[\\s-]+');
  return body ? new RegExp(`(^|[^\\p{L}\\p{N}])${body}(?=$|[^\\p{L}\\p{N}])`, 'giu') : null;
}
function ruleMatchesText(rule, text) {
  if (!rule || rule.enabled === false) return false;
  let lower = String(text || '').toLowerCase();
  (rule.excludeKeywords || []).forEach((ex) => {
    const re = phraseRegex(ex);
    if (re) lower = lower.replace(re, '$1 ');
  });
  return (rule.keywords || []).some((kw) => {
    const re = phraseRegex(kw);
    return re ? re.test(lower) : false;
  });
}

const slugify = (text) => String(text || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

const inputClass = 'w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#1A499A] focus:outline-none focus:ring-2 focus:ring-[#1A499A]/15';
const labelClass = 'block font-display text-xs font-semibold text-slate-600 mb-1';

function sourceOf(rule) {
  if (rule.image?.asset) return 'asset';
  if (rule.image?.url) return 'url';
  return 'manual';
}

export default function PhenomenonRulesPanel({ formId, formLabel, currentSetting, updateProductSetting, onSave, isSaving }) {
  const [defaults, setDefaults] = useState([]);
  const [serverRules, setServerRules] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [sample, setSample] = useState('');

  useEffect(() => {
    let alive = true;
    setLoadError('');
    api.getPhenomenonRules(formId)
      .then((res) => {
        if (!alive) return;
        setDefaults(res.defaults || []);
        setServerRules(res.rules || []);
      })
      .catch((err) => alive && setLoadError(err.message || 'Gagal memuat aturan fenomena'));
    return () => { alive = false; };
  }, [formId]);

  const stored = currentSetting.phenomenonRules;
  const isCustom = Array.isArray(stored);
  // undefined = belum diubah di sesi ini (tampilkan dari server); null = kembali ke bawaan.
  const rules = useMemo(() => {
    if (isCustom) return stored;
    if (stored === null) return defaults;
    return serverRules || defaults;
  }, [isCustom, stored, serverRules, defaults]);

  const setRules = (next) => updateProductSetting('phenomenonRules', next);
  const updateRule = (i, patch) => setRules(rules.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const moveRule = (i, dir) => {
    const j = i + dir;
    if (j < 0 || j >= rules.length) return;
    const next = [...rules];
    [next[i], next[j]] = [next[j], next[i]];
    setRules(next);
  };
  const addRule = () => {
    const used = new Set(rules.map((r) => r.id));
    let id = 'fenomena';
    for (let n = 2; used.has(id); n += 1) id = `fenomena-${n}`;
    setRules([...rules, { id, label: '', keywords: [], excludeKeywords: [], image: { url: '' }, enabled: true, isNew: true }]);
  };
  const setLabel = (i, label) => {
    const rule = rules[i];
    if (!rule.isNew) return updateRule(i, { label });
    const used = new Set(rules.filter((_, idx) => idx !== i).map((r) => r.id));
    let id = slugify(label) || 'fenomena';
    const base = id;
    for (let n = 2; used.has(id); n += 1) id = `${base}-${n}`.slice(0, 40);
    return updateRule(i, { label, id });
  };
  const setSource = (i, src) => {
    if (src === 'asset') updateRule(i, { image: { asset: rules[i].image?.asset || '' } });
    else if (src === 'url') updateRule(i, { image: { url: rules[i].image?.url || 'https://' } });
    else updateRule(i, { image: { url: '' } });
  };

  const samplePoints = fromLines(sample);
  const invalid = rules.filter((r) => !r.keywords?.length).length;

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <ImagePlus size={16} className="text-[#1A499A]" />
            <h4 className="font-display text-sm font-bold text-[#182168]">Deteksi Gambar Fenomena — {formLabel}</h4>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${isCustom ? 'bg-[#FFF3E8] text-[#C2410C]' : 'bg-slate-100 text-slate-500'}`}>
              {isCustom ? 'Diubah admin' : 'Bawaan'}
            </span>
          </div>
          <p className="mt-1 max-w-3xl text-xs text-slate-500">
            Poin Dinamika/Berita Atmosfer yang menyebut <strong>kata kunci</strong> diberi gambar fenomena; bila sumbernya
            upload manual, dashboard meminta gambar sebelum infografis dibuat. Kata kunci dicocokkan sebagai <strong>kata utuh</strong>
            {' '}(“siklon” tidak cocok dengan “siklonik”). Frasa di <strong>Kecualikan</strong> dibuang dulu dari poin, mis.
            “sirkulasi siklonik” tidak dihitung sebagai siklon. Urutan = prioritas bila satu poin menyebut beberapa fenomena.
          </p>
        </div>
        <div className="flex gap-1.5">
          {isCustom && (
            <button
              type="button"
              onClick={() => setRules(null)}
              className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100"
            >
              <RotateCcw size={13} /> Kembalikan bawaan
            </button>
          )}
          <button
            type="button"
            onClick={addRule}
            className="flex items-center gap-1 rounded-xl border border-[#1A499A]/30 bg-white px-3 py-1.5 text-xs font-bold text-[#1A499A] hover:bg-[#EEF3FB]"
          >
            <Plus size={13} /> Tambah fenomena
          </button>
        </div>
      </div>

      {loadError && <p className="text-xs font-semibold text-red-600">{loadError}</p>}

      <div className="space-y-3">
        {rules.map((rule, i) => {
          const src = sourceOf(rule);
          return (
            <div key={`${rule.id}-${i}`} className={`rounded-xl border bg-white p-3 ${rule.enabled === false ? 'border-dashed border-slate-300 opacity-70' : 'border-slate-200'}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-6 text-center text-xs font-bold text-slate-400">{i + 1}</span>
                <input
                  value={rule.label}
                  onChange={(e) => setLabel(i, e.target.value)}
                  placeholder="Nama fenomena, mis. Siklon Tropis"
                  className={`${inputClass} min-w-[200px] flex-1 font-semibold`}
                  aria-label="Nama fenomena"
                />
                <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] text-slate-500" title="ID dipakai untuk nama file gambar upload; tidak berubah setelah disimpan">
                  id: {rule.id}
                </span>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <input
                    type="checkbox"
                    checked={rule.enabled !== false}
                    onChange={(e) => updateRule(i, { enabled: e.target.checked })}
                  />
                  Aktif
                </label>
                <button type="button" onClick={() => moveRule(i, -1)} disabled={i === 0} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 disabled:opacity-30" aria-label="Naikkan prioritas"><ArrowUp size={13} /></button>
                <button type="button" onClick={() => moveRule(i, 1)} disabled={i === rules.length - 1} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 disabled:opacity-30" aria-label="Turunkan prioritas"><ArrowDown size={13} /></button>
                <button type="button" onClick={() => setRules(rules.filter((_, idx) => idx !== i))} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Hapus fenomena"><Trash2 size={13} /></button>
              </div>

              <div className="mt-3 grid gap-3 md:grid-cols-3">
                <div>
                  <label className={labelClass}>Kata kunci (satu per baris)</label>
                  <textarea
                    rows={4}
                    value={toLines(rule.keywords)}
                    onChange={(e) => updateRule(i, { keywords: e.target.value.split('\n') })}
                    onBlur={(e) => updateRule(i, { keywords: fromLines(e.target.value) })}
                    className={inputClass}
                    placeholder={'bibit siklon\nsiklon'}
                  />
                  {!fromLines(toLines(rule.keywords)).length && <p className="mt-1 text-[11px] font-semibold text-red-600">Wajib diisi; fenomena tanpa kata kunci tidak disimpan.</p>}
                </div>
                <div>
                  <label className={labelClass}>Kecualikan (tidak dihitung)</label>
                  <textarea
                    rows={4}
                    value={toLines(rule.excludeKeywords)}
                    onChange={(e) => updateRule(i, { excludeKeywords: e.target.value.split('\n') })}
                    onBlur={(e) => updateRule(i, { excludeKeywords: fromLines(e.target.value) })}
                    className={inputClass}
                    placeholder="(opsional) frasa yang bukan fenomena ini"
                  />
                </div>
                <div className="space-y-2">
                  <label className={labelClass}>Sumber gambar</label>
                  <select value={src} onChange={(e) => setSource(i, e.target.value)} className={inputClass}>
                    <option value="manual">Upload manual saat infografis dibuat</option>
                    <option value="asset">Atmosfer Assets (kunci aset)</option>
                    <option value="url">URL gambar (https)</option>
                  </select>
                  {src === 'asset' && (
                    <input value={rule.image?.asset || ''} onChange={(e) => updateRule(i, { image: { asset: e.target.value } })} placeholder="mis. mjo" className={`${inputClass} font-mono`} aria-label="Kunci aset" />
                  )}
                  {src === 'url' && (
                    <input value={rule.image?.url || ''} onChange={(e) => updateRule(i, { image: { url: e.target.value } })} placeholder="https://…" className={`${inputClass} font-mono`} aria-label="URL gambar" />
                  )}
                  <p className="text-[11px] text-slate-500">Gambar upload manual selalu didahulukan bila ada.</p>
                </div>
              </div>
            </div>
          );
        })}
        {!rules.length && <p className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-center text-xs text-slate-500">Tidak ada fenomena — infografis tidak akan meminta gambar.</p>}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3">
        <label className={`${labelClass} flex items-center gap-1.5`}><FlaskConical size={13} className="text-[#1A499A]" /> Uji deteksi (tempel poin, satu per baris)</label>
        <textarea rows={3} value={sample} onChange={(e) => setSample(e.target.value)} className={inputClass} placeholder={'Terdapat sirkulasi siklonik di Samudra Hindia selatan NTT\nBibit Siklon 93S terpantau di Laut Timor'} />
        {samplePoints.length > 0 && (
          <ul className="mt-2 space-y-1">
            {samplePoints.map((p, idx) => {
              const hits = rules.filter((r) => ruleMatchesText({ ...r, keywords: fromLines(toLines(r.keywords)), excludeKeywords: fromLines(toLines(r.excludeKeywords)) }, p));
              return (
                <li key={idx} className="flex flex-wrap items-start gap-2 text-xs">
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${hits.length ? 'bg-[#FFF3E8] text-[#C2410C]' : 'bg-slate-100 text-slate-500'}`}>
                    {hits.length ? hits.map((h) => h.label || h.id).join(', ') : 'Tidak terdeteksi'}
                  </span>
                  <span className="text-slate-600">{p}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onSave}
          disabled={isSaving}
          className="flex items-center gap-1.5 rounded-xl bg-[#1A499A] px-4 py-2 text-xs font-bold text-white hover:bg-[#182168] disabled:opacity-60"
        >
          <Save size={13} /> Simpan aturan fenomena
        </button>
        {invalid > 0 && <span className="text-xs font-semibold text-red-600">{invalid} fenomena tanpa kata kunci akan dibuang saat disimpan.</span>}
      </div>
    </div>
  );
}
