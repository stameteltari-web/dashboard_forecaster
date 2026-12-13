import React, { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, Sparkles, Eye, MessageCircle, Wand2 } from 'lucide-react';
import api from '@/api/client';
import { useToast } from '@/context/ToastContext';

const MIN_CAPTIONS = 3;
const textareaClass =
  'w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#4D99D3]/40';

function PreviewBox({ preview, target }) {
  if (preview.target !== target || (!preview.loading && !preview.text)) return null;
  return (
    <div className="mt-2 rounded-xl border border-[#4D99D3]/40 bg-[#4D99D3]/5 p-3">
      <p className="text-[10px] font-bold text-[#1A499A] uppercase mb-1">
        {preview.loading ? 'Membuat preview…' : `Preview — ${preview.source}`}
      </p>
      {!preview.loading && <pre className="whitespace-pre-wrap text-xs text-slate-700 font-sans">{preview.text}</pre>}
    </div>
  );
}

/**
 * Pengaturan caption kirim sosmed & WhatsApp per produk (Admin → Produk Dashboard → Webhook & Sosmed).
 * Disimpan di productSettings[type]: sosmedCaptions[], waCaption, aiCaptionEnabled, aiCaptionPrompt.
 * Alur kirim: AI generate dulu → bila gagal, salah satu caption manual dipilih acak.
 */
export default function SosmedCaptionSettings({ productId, productLabel, setting, onChange }) {
  const { showToast } = useToast();
  const [meta, setMeta] = useState(null);
  const [preview, setPreview] = useState({ target: null, text: '', source: '', loading: false });
  const lastFocus = useRef({ target: null, el: null });

  useEffect(() => {
    let alive = true;
    api.getSosmedCaptionKeys()
      .then((res) => { if (alive) setMeta(res); })
      .catch((err) => showToast(err.message || 'Gagal memuat daftar key caption', 'error'));
    return () => { alive = false; };
  }, [showToast]);

  const keys = meta?.keys?.[productId] || [];
  const captions = Array.isArray(setting.sosmedCaptions) ? setting.sosmedCaptions : [];
  const filledCount = captions.filter((c) => String(c || '').trim()).length;
  const aiEnabled = setting.aiCaptionEnabled !== false;

  const setCaptions = (next) => onChange('sosmedCaptions', next);
  const updateCaption = (idx, value) => setCaptions(captions.map((c, i) => (i === idx ? value : c)));

  const insertKey = (key) => {
    const token = `{{${key}}}`;
    const { target, el } = lastFocus.current;
    if (!target || !el) {
      navigator.clipboard?.writeText(token);
      showToast(`${token} disalin. Klik kolom caption dulu untuk menyisipkan langsung.`, 'info');
      return;
    }
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const value = el.value.slice(0, start) + token + el.value.slice(end);
    if (target === 'wa') onChange('waCaption', value);
    else updateCaption(target, value);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const handlePreview = async (target, template) => {
    setPreview({ target, text: '', source: '', loading: true });
    try {
      const res = await api.previewSosmedCaption({ type: productId, template });
      setPreview({ target, text: res.text, source: res.source === 'sample' ? 'data contoh' : `data terbaru (${String(res.tglId || '').slice(0, 10)})`, loading: false });
    } catch (err) {
      setPreview({ target: null, text: '', source: '', loading: false });
      showToast(err.message || 'Gagal membuat preview', 'error');
    }
  };

  const focusProps = (target) => ({
    onFocus: (e) => { lastFocus.current = { target, el: e.target }; },
  });

  return (
    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
      <div>
        <h4 className="text-xs font-black text-[#182168] uppercase tracking-wider">Caption Sosmed & WhatsApp — {productLabel}</h4>
        <p className="text-[11px] text-slate-500 mt-1">
          Saat Kirim, portal mencoba <b>AI generate</b> dulu. Bila AI gagal atau dimatikan, salah satu caption manual dipilih <b>acak</b>.
          Payload ke n8n: produk, link infografis, dan caption.
        </p>
      </div>

      {/* Key */}
      <div>
        <p className="text-[10px] font-bold text-slate-500 uppercase mb-1.5">Key data form (klik untuk menyisipkan ke kolom yang terakhir dipilih)</p>
        <div className="flex flex-wrap gap-1.5">
          {keys.length === 0 && <span className="text-xs text-slate-400 italic">Memuat…</span>}
          {keys.map((k) => (
            <button
              key={k.key}
              type="button"
              onClick={() => insertKey(k.key)}
              title={`${k.label}\nContoh: ${k.example}`}
              className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-mono text-[#1A499A] hover:bg-[#1A499A] hover:text-white transition"
            >
              {`{{${k.key}}}`}
            </button>
          ))}
        </div>
      </div>

      {/* AI */}
      <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-2">
        <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
          <input type="checkbox" checked={aiEnabled} onChange={(e) => onChange('aiCaptionEnabled', e.target.checked)} className="accent-[#60A945]" />
          <Sparkles size={13} className="text-[#F36821]" /> Gunakan AI generate (Gemini) sebelum caption manual
        </label>
        {aiEnabled && (
          <textarea
            rows={2}
            value={setting.aiCaptionPrompt || ''}
            onChange={(e) => onChange('aiCaptionPrompt', e.target.value)}
            placeholder="Instruksi tambahan untuk AI (opsional), mis. 'Sapa dengan Sobat BMKG, maksimal 5 emoji'"
            className={textareaClass}
          />
        )}
      </div>

      {/* Caption manual */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] font-bold text-slate-500 uppercase">
            Caption manual sosmed ({filledCount}) — minimal {MIN_CAPTIONS}
          </p>
          <div className="flex gap-1.5">
            {meta?.defaults?.[productId] && (
              <button
                type="button"
                onClick={() => setCaptions([...captions.filter((c) => String(c || '').trim()), ...meta.defaults[productId]])}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-600 hover:bg-slate-100 flex items-center gap-1"
              >
                <Wand2 size={12} /> Tambah contoh
              </button>
            )}
            <button
              type="button"
              onClick={() => setCaptions([...captions, ''])}
              className="px-2.5 py-1 rounded-lg bg-[#1A499A] text-white text-[11px] font-bold flex items-center gap-1"
            >
              <Plus size={12} /> Caption
            </button>
          </div>
        </div>

        {filledCount < MIN_CAPTIONS && (
          <p className="text-[11px] font-semibold text-[#7F4924] bg-[#FAC016]/20 border border-[#FAC016]/50 rounded-lg px-2.5 py-1.5">
            {filledCount === 0
              ? 'Belum ada caption manual: saat ini dipakai caption contoh bawaan. Tambahkan minimal 3 agar variasinya sesuai kebutuhan.'
              : `Tambahkan ${MIN_CAPTIONS - filledCount} caption lagi agar caption yang dikirim lebih bervariasi.`}
          </p>
        )}

        {captions.map((c, idx) => (
          <div key={idx} className="rounded-xl bg-white border border-slate-200 p-2.5">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold text-[#182168]">Caption {idx + 1}</span>
              <div className="flex gap-1">
                <button type="button" onClick={() => handlePreview(idx, c)} className="p-1 text-[#1A499A] hover:bg-slate-100 rounded" title="Preview dengan data">
                  <Eye size={14} />
                </button>
                <button type="button" onClick={() => setCaptions(captions.filter((_, i) => i !== idx))} className="p-1 text-red-500 hover:bg-red-50 rounded" title="Hapus">
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            <textarea rows={5} value={c} onChange={(e) => updateCaption(idx, e.target.value)} {...focusProps(idx)} className={textareaClass} />
            <PreviewBox preview={preview} target={idx} />
          </div>
        ))}
      </div>

      {/* WA */}
      <div className="rounded-xl bg-white border border-slate-200 p-2.5">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-bold text-[#182168] flex items-center gap-1.5">
            <MessageCircle size={13} className="text-[#60A945]" /> Caption WhatsApp (satu, tidak dikirim ke sosmed)
          </span>
          <button
            type="button"
            onClick={() => handlePreview('wa', setting.waCaption || meta?.waDefaults?.[productId] || '')}
            className="p-1 text-[#1A499A] hover:bg-slate-100 rounded"
            title="Preview dengan data"
          >
            <Eye size={14} />
          </button>
        </div>
        <textarea
          rows={5}
          value={setting.waCaption || ''}
          onChange={(e) => onChange('waCaption', e.target.value)}
          placeholder={meta?.waDefaults?.[productId] || ''}
          {...focusProps('wa')}
          className={textareaClass}
        />
        <p className="text-[10px] text-slate-400 mt-1">Kosong = memakai contoh bawaan. Disiapkan untuk tombol Kirim ke WA berikutnya.</p>
        <PreviewBox preview={preview} target="wa" />
      </div>
    </div>
  );
}
