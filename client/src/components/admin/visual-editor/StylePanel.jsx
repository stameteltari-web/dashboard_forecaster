import React, { useState } from 'react';
import {
  AlignCenter, AlignHorizontalJustifyCenter, AlignHorizontalJustifyEnd, AlignHorizontalJustifyStart, AlignJustify, AlignLeft, AlignRight,
  AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, AlignVerticalJustifyStart, ChevronDown, Copy, Database, Italic, RotateCcw, Trash2, Underline,
} from 'lucide-react';
import { Button } from '@/components/form';
import api from '@/api/client';
import { BMKG_COLORS, BOX_SHADOWS, FONTS, FONT_WEIGHTS, TEXT_SHADOWS } from './constants';
import { formatColor, parseColor } from './color';
import ItemContentPanel from './ItemContentPanel';

const INPUT = 'w-full min-w-0 rounded-lg border border-[#E6E7E8] bg-white px-2 py-1.5 text-sm text-[#182168] focus:outline-none focus:border-[#1A499A] disabled:bg-slate-100';
const TOGGLE = 'inline-flex items-center justify-center h-8 min-w-8 px-1.5 rounded-lg border text-sm';
const toggleClass = (on) => `${TOGGLE} ${on ? 'bg-[#1A499A] border-[#1A499A] text-white' : 'bg-white border-[#E6E7E8] text-slate-600 hover:border-[#1A499A]'}`;
const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };

function Section({ title, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b border-[#E6E7E8]">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="w-full flex items-center justify-between px-4 py-2.5 text-sm font-semibold text-[#182168] hover:bg-slate-50">
        {title}
        <ChevronDown size={16} className={`text-slate-500 transition-transform ${open ? '' : '-rotate-90'}`} />
      </button>
      {open && <div className="px-4 pb-4 space-y-3">{children}</div>}
    </section>
  );
}

function Row({ label, edited, onReset, children }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1 min-h-5">
        <span className="text-xs font-semibold text-slate-600">{label}</span>
        {edited && (
          <button type="button" onClick={onReset} title={`Kembalikan ${label.toLowerCase()} ke asli`} aria-label={`Kembalikan ${label.toLowerCase()} ke asli`} className="text-[#1A499A] hover:text-[#DD101A] p-0.5">
            <RotateCcw size={13} />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

/** Input angka: diterapkan saat Enter, panah, atau pindah fokus. */
function NumberInput({ value, onCommit, label, suffix = '', step = 1, min }) {
  const [draft, setDraft] = useState(null);
  const shown = draft ?? String(Math.round(value * 100) / 100);
  const commit = (text) => {
    const n = parseFloat(String(text).replace(',', '.'));
    setDraft(null);
    if (Number.isFinite(n) && n !== Math.round(value * 100) / 100) onCommit(min === undefined ? n : Math.max(min, n));
  };
  return (
    <label className="flex items-center gap-1.5 min-w-0">
      {label && <span className="text-xs font-semibold text-slate-500 shrink-0 w-4">{label}</span>}
      <span className="relative flex-1 min-w-0">
        <input
          type="text"
          inputMode="decimal"
          aria-label={label}
          value={shown}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={(e) => draft !== null && commit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit(e.currentTarget.value);
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault();
              const next = num(shown) + (e.key === 'ArrowUp' ? step : -step) * (e.shiftKey ? 10 : 1);
              setDraft(null);
              onCommit(min === undefined ? next : Math.max(min, next));
            }
          }}
          className={`${INPUT} ${suffix ? 'pr-6' : ''}`}
        />
        {suffix && <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-500 pointer-events-none">{suffix}</span>}
      </span>
    </label>
  );
}

function ColorPicker({ value, onChange, label }) {
  const color = parseColor(value) || { hex: '#FFFFFF', alpha: 1 };
  const pick = (hex, alpha = color.alpha || 1) => onChange(formatColor(hex, alpha));
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {BMKG_COLORS.map((c) => (
          <button
            key={c.hex}
            type="button"
            title={`${c.name} ${c.hex}`}
            aria-label={`${label}: ${c.name}`}
            onClick={() => pick(c.hex)}
            className={`w-6 h-6 rounded-md border ${color.hex === c.hex && color.alpha > 0 ? 'ring-2 ring-offset-1 ring-[#1A499A] border-white' : 'border-slate-300'}`}
            style={{ background: c.hex }}
          />
        ))}
      </div>
      <div className="grid grid-cols-[36px_1fr_76px] gap-2 items-center">
        <input type="color" aria-label={`${label}: warna lain`} title="Warna lain" value={color.hex.toLowerCase()} onChange={(e) => pick(e.target.value.toUpperCase())} className="w-9 h-8 rounded-lg border border-[#E6E7E8] bg-white p-0.5 cursor-pointer" />
        <HexInput key={color.hex} hex={color.hex} onCommit={pick} label={label} />
        <NumberInput value={Math.round(color.alpha * 100)} suffix="%" min={0} onCommit={(n) => pick(color.hex, Math.min(100, n) / 100)} />
      </div>
    </div>
  );
}

function HexInput({ hex, onCommit, label }) {
  const [draft, setDraft] = useState(hex);
  const commit = () => { const c = parseColor(draft.startsWith('#') ? draft : `#${draft}`); if (c && c.hex !== hex) onCommit(c.hex); else setDraft(hex); };
  return <input type="text" aria-label={`${label}: kode warna`} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()} className={`${INPUT} font-mono`} />;
}

const gradientOf = (value) => {
  const m = /linear-gradient\(\s*([\d.]+)deg\s*,\s*(#[\da-f]{3,8}|rgba?\([^)]*\))[^,]*,\s*(#[\da-f]{3,8}|rgba?\([^)]*\))/i.exec(value || '');
  return m ? { angle: Number(m[1]), from: m[2], to: m[3] } : null;
};
const MAX_ITEMS = 40;
const imageOf = (value) => /visual-asset:([A-Za-z0-9_.-]+)/.exec(value || '')?.[1] || null;

/**
 * Panel gaya. info = { rect, css (nilai terhitung), rule (editan tersimpan), count, tag, own, parts, name }.
 * onStyle(patch) menerima { properti: nilai | null }; null mengembalikan ke gaya asli.
 */
export default function StylePanel({ info, multiCount, images, textRef, onStyle, onRect, onAlign, onText, onClear, onDuplicate, onDelete, onPickImage, onSwap }) {
  if (!info) {
    return (
      <div className="p-5 text-sm text-slate-600 space-y-3">
        <p className="font-semibold text-[#182168]">Klik elemen di slide untuk mengubah gayanya.</p>
        <ul className="space-y-1.5 list-disc pl-4">
          <li>Seret untuk memindahkan, tarik kotak kecil untuk mengubah ukuran.</li>
          <li>Klik ganda untuk masuk ke elemen di dalamnya, Ctrl+klik untuk langsung ke elemen terdalam.</li>
          <li>Shift+klik memilih beberapa elemen.</li>
          <li>Panah menggeser 1 px, Shift+panah 10 px.</li>
          <li>Tahan Alt saat menyeret untuk mematikan garis bantu.</li>
        </ul>
      </div>
    );
  }
  const { rect, css, rule, count, tag, own, parts, name, items } = info;
  const get = (prop) => rule[prop] ?? css[prop] ?? '';
  const row = (label, props) => ({ label, edited: !own && props.some((p) => rule[p] !== undefined), onReset: () => onStyle(Object.fromEntries(props.map((p) => [p, null]))) });
  // Data yang isinya bisa diganti per item ditampilkan di "Isi tiap item", bukan sebagai kode.
  const swappable = (i) => items.some((x) => x.index === info.index && x.part === i);
  const isMedia = tag.name === 'img';
  const isSvg = tag.name === 'svg';
  const hasText = !isMedia && !isSvg && !['kotak', 'lingkaran', 'garis'].includes(tag.type);
  const background = rule.background || '';
  const gradient = gradientOf(background);
  const bgImage = imageOf(background);
  const bgMode = bgImage ? 'gambar' : gradient ? 'gradasi' : 'warna';
  const bgColor = background && !gradient && !bgImage ? background : css['background-color'];
  const setGradient = (g) => onStyle({ background: `linear-gradient(${g.angle}deg, ${g.from}, ${g.to})` });
  const decoration = get('text-decoration-line') || css['text-decoration-line'];
  const spacing = (kind) => ['top', 'right', 'bottom', 'left'].map((side) => [`${kind}-${side}`, { top: 'A', right: 'Ka', bottom: 'B', left: 'Ki' }[side]]);

  return (
    <div>
      <div className="px-4 py-3 border-b border-[#E6E7E8]">
        <h2 className="text-sm font-semibold text-[#182168] truncate" title={name}>{multiCount > 1 ? `${multiCount} elemen dipilih` : name}</h2>
        {count > 1 && <p className="mt-1 text-xs text-[#7a5a00] bg-[#FAC016]/20 rounded-lg px-2 py-1">Elemen berulang: gaya berlaku untuk {count} item sekaligus.{items.length > 0 && ' Isi tiap item bisa diganti sendiri-sendiri di bawah.'}</p>}
        {info.formula && <p className="mt-1 text-xs text-[#7a5a00] bg-[#FAC016]/20 rounded-lg px-2 py-1">Sebagian gaya elemen ini dihitung otomatis dari data. Nilai yang Anda ubah menjadi tetap.</p>}
        <div className="flex flex-wrap gap-2 mt-2">
          {own && <Button size="sm" variant="secondary" icon={Copy} onClick={onDuplicate}>Duplikat</Button>}
          <Button size="sm" variant="ghost" icon={Trash2} onClick={onDelete}>{own ? 'Hapus' : 'Sembunyikan'}</Button>
          {!own && Object.keys(rule).length > 0 && <Button size="sm" variant="ghost" icon={RotateCcw} onClick={onClear}>Hapus semua editan</Button>}
        </div>
      </div>

      {multiCount === 1 && parts.some((p, i) => p.type === 'text' || (p.type === 'data' && !swappable(i))) && (
        <Section title="Isi teks">
          {parts.map((p, i) => {
            if (p.type === 'data' && !swappable(i)) {
              return (
                <div key={i} className="flex items-center gap-2 rounded-lg bg-[#4D99D3]/15 px-2.5 py-1.5 text-xs text-[#1A499A]" title={p.text}>
                  <Database size={13} className="shrink-0" /><span className="truncate">Data otomatis: <code className="font-mono">{p.text}</code></span>
                </div>
              );
            }
            if (p.type !== 'text') return null;
            return (
              <textarea
                key={i}
                ref={parts.findIndex((x) => x.type === 'text') === i ? textRef : undefined}
                aria-label="Isi teks"
                rows={Math.min(5, Math.max(2, p.text.split('\n').length))}
                value={p.text}
                onChange={(e) => onText(i, e.target.value)}
                className={INPUT}
              />
            );
          })}
        </Section>
      )}

      {multiCount === 1 && items.length > 0 && (
        <Section title={count > 1 ? 'Isi tiap item' : 'Isi ikon & item'}>
          {items.length > MAX_ITEMS
            ? <p className="text-xs text-slate-600">Ada {items.length} isi di dalam elemen ini. Klik ganda untuk memilih bagian yang lebih kecil.</p>
            : <ItemContentPanel items={items} onSwap={onSwap} onPickImage={onPickImage} />}
        </Section>
      )}

      <Section title="Posisi & ukuran">
        {multiCount === 1 && (
          <Row {...row('Posisi dan ukuran (px)', ['translate', 'width', 'height', 'min-width', 'max-width', 'min-height', 'max-height', 'flex', 'box-sizing', 'display'])}>
            <div className="grid grid-cols-2 gap-2">
              <NumberInput label="X" value={Math.round(rect.x)} onCommit={(x) => onRect({ x })} />
              <NumberInput label="Y" value={Math.round(rect.y)} onCommit={(y) => onRect({ y })} />
              <NumberInput label="L" value={Math.round(rect.w)} min={4} onCommit={(w) => onRect({ w })} />
              <NumberInput label="T" value={Math.round(rect.h)} min={4} onCommit={(h) => onRect({ h })} />
            </div>
          </Row>
        )}
        <Row label={multiCount > 1 ? 'Ratakan antar elemen' : 'Ratakan ke slide'}>
          <div className="flex flex-wrap gap-1">
            {[['left', AlignHorizontalJustifyStart, 'kiri'], ['center', AlignHorizontalJustifyCenter, 'tengah mendatar'], ['right', AlignHorizontalJustifyEnd, 'kanan'],
              ['top', AlignVerticalJustifyStart, 'atas'], ['middle', AlignVerticalJustifyCenter, 'tengah tegak'], ['bottom', AlignVerticalJustifyEnd, 'bawah']].map(([id, Icon, text]) => (
                <button key={id} type="button" title={`Rata ${text}`} aria-label={`Rata ${text}`} onClick={() => onAlign(id)} className={toggleClass(false)}><Icon size={16} /></button>
            ))}
          </div>
        </Row>
        <div className="grid grid-cols-2 gap-2">
          <Row {...row('Putar', ['rotate'])}><NumberInput value={num(get('rotate'))} suffix="°" onCommit={(n) => onStyle({ rotate: `${n}deg` })} /></Row>
          <Row {...row('Urutan tumpuk', ['z-index', 'position'])}>
            <NumberInput value={num(get('z-index'))} onCommit={(n) => onStyle({ 'z-index': String(Math.round(n)), ...(css.position === 'static' ? { position: 'relative' } : {}) })} />
          </Row>
        </div>
      </Section>

      {hasText && (
        <Section title="Teks">
          <Row {...row('Font', ['font-family'])}>
            <select aria-label="Font" className={INPUT} value={FONTS.find((f) => get('font-family').replace(/["']/g, '').startsWith(f.label))?.value || ''} onChange={(e) => onStyle({ 'font-family': e.target.value })}>
              <option value="" disabled>Font lain</option>
              {FONTS.map((f) => <option key={f.label} value={f.value}>{f.label}{f.brand ? ' (BMKG)' : ''}</option>)}
            </select>
          </Row>
          <div className="grid grid-cols-2 gap-2">
            <Row {...row('Ukuran', ['font-size'])}><NumberInput value={num(get('font-size'))} suffix="px" min={6} onCommit={(n) => onStyle({ 'font-size': `${n}px` })} /></Row>
            <Row {...row('Ketebalan', ['font-weight'])}>
              <select aria-label="Ketebalan" className={INPUT} value={FONT_WEIGHTS.includes(String(get('font-weight'))) ? String(get('font-weight')) : '400'} onChange={(e) => onStyle({ 'font-weight': e.target.value })}>
                {FONT_WEIGHTS.map((w) => <option key={w}>{w}</option>)}
              </select>
            </Row>
            <Row {...row('Jarak baris', ['line-height'])}>
              <NumberInput step={0.05} min={0.6} value={get('line-height') === 'normal' ? 1.2 : /px$/.test(get('line-height')) ? num(get('line-height')) / (num(get('font-size')) || 1) : num(get('line-height'))} onCommit={(n) => onStyle({ 'line-height': String(Math.round(n * 100) / 100) })} />
            </Row>
            <Row {...row('Jarak huruf', ['letter-spacing'])}><NumberInput step={0.5} value={num(get('letter-spacing'))} suffix="px" onCommit={(n) => onStyle({ 'letter-spacing': `${n}px` })} /></Row>
          </div>
          <Row {...row('Perataan dan bentuk', ['text-align', 'font-style', 'text-decoration-line', 'text-transform'])}>
            <div className="flex flex-wrap gap-1">
              {[['left', AlignLeft, 'kiri'], ['center', AlignCenter, 'tengah'], ['right', AlignRight, 'kanan'], ['justify', AlignJustify, 'kiri-kanan']].map(([v, Icon, text]) => (
                <button key={v} type="button" title={`Teks rata ${text}`} aria-label={`Teks rata ${text}`} aria-pressed={get('text-align') === v} onClick={() => onStyle({ 'text-align': v })} className={toggleClass(get('text-align') === v)}><Icon size={16} /></button>
              ))}
              <button type="button" title="Miring" aria-label="Miring" aria-pressed={get('font-style') === 'italic'} onClick={() => onStyle({ 'font-style': get('font-style') === 'italic' ? 'normal' : 'italic' })} className={toggleClass(get('font-style') === 'italic')}><Italic size={16} /></button>
              <button type="button" title="Garis bawah" aria-label="Garis bawah" aria-pressed={decoration === 'underline'} onClick={() => onStyle({ 'text-decoration-line': decoration === 'underline' ? 'none' : 'underline' })} className={toggleClass(decoration === 'underline')}><Underline size={16} /></button>
              <button type="button" title="Huruf kapital" aria-label="Huruf kapital" aria-pressed={get('text-transform') === 'uppercase'} onClick={() => onStyle({ 'text-transform': get('text-transform') === 'uppercase' ? 'none' : 'uppercase' })} className={toggleClass(get('text-transform') === 'uppercase')}>AA</button>
            </div>
          </Row>
          <Row {...row('Bayangan teks', ['text-shadow'])}><Presets label="Bayangan teks" items={TEXT_SHADOWS} value={rule['text-shadow'] ?? (css['text-shadow'] === 'none' ? 'none' : '')} onChange={(v) => onStyle({ 'text-shadow': v })} /></Row>
        </Section>
      )}

      {(hasText || isSvg) && (
        <Section title={isSvg ? 'Warna ikon' : 'Warna teks'}>
          <Row {...row('Warna', ['color'])}><ColorPicker label="Warna teks" value={get('color')} onChange={(v) => onStyle({ color: v })} /></Row>
          {isSvg && !own && <p className="text-xs text-slate-600">Ikon bawaan template memakai warna tetap di kode, jadi warnanya mungkin tidak berubah.</p>}
        </Section>
      )}

      {!isSvg && (
        <Section title="Latar" defaultOpen={!hasText}>
          <Row {...row('Isi latar', ['background'])}>
            <div className="flex gap-1 mb-3">
              {[['warna', 'Warna'], ['gradasi', 'Gradasi'], ['gambar', 'Gambar']].map(([id, text]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={bgMode === id}
                  onClick={() => {
                    if (id === 'warna') onStyle({ background: '#1A499A' });
                    if (id === 'gradasi') setGradient({ angle: 160, from: '#182168', to: '#4D99D3' });
                    if (id === 'gambar') onPickImage((n) => onStyle({ background: `url('visual-asset:${n}') center / cover no-repeat` }));
                  }}
                  className={`${toggleClass(bgMode === id)} flex-1 text-xs font-semibold`}
                >{text}</button>
              ))}
            </div>
            {bgMode === 'warna' && <ColorPicker label="Warna latar" value={bgColor} onChange={(v) => onStyle({ background: v })} />}
            {bgMode === 'gradasi' && (
              <div className="space-y-3">
                <ColorPicker label="Warna awal" value={gradient.from} onChange={(from) => setGradient({ ...gradient, from })} />
                <ColorPicker label="Warna akhir" value={gradient.to} onChange={(to) => setGradient({ ...gradient, to })} />
                <NumberInput value={gradient.angle} suffix="°" onCommit={(angle) => setGradient({ ...gradient, angle })} />
              </div>
            )}
            {bgMode === 'gambar' && (
              <div className="flex items-center gap-3">
                {images.some((x) => x.name === bgImage) && <img src={api.infographicImageUrl(bgImage)} alt="" className="w-16 h-16 object-cover rounded-lg border border-[#E6E7E8]" />}
                <select aria-label="Cara gambar mengisi bidang" className={INPUT} value={/contain/.test(background) ? 'contain' : 'cover'} onChange={(e) => onStyle({ background: `url('visual-asset:${bgImage}') center / ${e.target.value} no-repeat` })}>
                  <option value="cover">Penuhi bidang</option>
                  <option value="contain">Tampilkan utuh</option>
                </select>
              </div>
            )}
          </Row>
        </Section>
      )}

      <Section title={isMedia ? 'Gambar, garis & sudut' : 'Garis & sudut'} defaultOpen={isMedia}>
        {isMedia && (
          <Row {...row('Isi bidang', ['object-fit'])}>
            <select aria-label="Isi bidang" className={INPUT} value={get('object-fit')} onChange={(e) => onStyle({ 'object-fit': e.target.value })}>
              <option value="contain">Tampilkan utuh</option><option value="cover">Penuhi bidang</option><option value="fill">Regangkan</option>
            </select>
          </Row>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Row {...row('Tebal garis', ['border'])}>
            <NumberInput min={0} suffix="px" value={num(css['border-top-width'])} onCommit={(n) => onStyle({ border: `${n}px ${css['border-top-style'] === 'none' ? 'solid' : css['border-top-style']} ${num(css['border-top-width']) ? css['border-top-color'] : '#4D99D3'}` })} />
          </Row>
          <Row {...row('Sudut', ['border-radius'])}><NumberInput min={0} suffix={/%$/.test(get('border-radius')) ? '%' : 'px'} value={num(get('border-radius'))} onCommit={(n) => onStyle({ 'border-radius': `${n}${/%$/.test(get('border-radius')) ? '%' : 'px'}` })} /></Row>
        </div>
        {num(css['border-top-width']) > 0 && (
          <>
            <Row label="Bentuk garis">
              <select aria-label="Bentuk garis" className={INPUT} value={css['border-top-style']} onChange={(e) => onStyle({ border: `${css['border-top-width']} ${e.target.value} ${css['border-top-color']}` })}>
                <option value="solid">Lurus</option><option value="dashed">Putus-putus</option><option value="dotted">Titik</option><option value="double">Ganda</option>
              </select>
            </Row>
            <Row label="Warna garis"><ColorPicker label="Warna garis" value={css['border-top-color']} onChange={(v) => onStyle({ border: `${css['border-top-width']} ${css['border-top-style']} ${v}` })} /></Row>
          </>
        )}
      </Section>

      <Section title="Bayangan & opasitas" defaultOpen={false}>
        <Row {...row('Bayangan bidang', ['box-shadow'])}><Presets label="Bayangan bidang" items={BOX_SHADOWS} value={rule['box-shadow'] ?? (css['box-shadow'] === 'none' ? 'none' : '')} onChange={(v) => onStyle({ 'box-shadow': v })} /></Row>
        <Row {...row('Opasitas', ['opacity'])}>
          <div className="grid grid-cols-[1fr_76px] gap-2 items-center">
            <input type="range" min="0" max="100" aria-label="Opasitas" value={Math.round(num(get('opacity')) * 100)} onChange={(e) => onStyle({ opacity: String(Number(e.target.value) / 100) })} className="accent-[#1A499A]" />
            <NumberInput min={0} suffix="%" value={Math.round(num(get('opacity')) * 100)} onCommit={(n) => onStyle({ opacity: String(Math.min(100, n) / 100) })} />
          </div>
        </Row>
      </Section>

      {!isSvg && (
        <Section title="Jarak dalam & luar" defaultOpen={false}>
          {[['padding', 'Jarak dalam'], ['margin', 'Jarak luar']].map(([kind, label]) => (
            <Row key={kind} {...row(`${label}: atas, kanan, bawah, kiri (px)`, spacing(kind).map(([p]) => p))}>
              <div className="grid grid-cols-4 gap-1.5">
                {spacing(kind).map(([prop]) => <NumberInput key={prop} value={num(get(prop))} min={kind === 'padding' ? 0 : undefined} onCommit={(n) => onStyle({ [prop]: `${n}px` })} />)}
              </div>
            </Row>
          ))}
          {/flex|grid/.test(css.display) && <Row {...row('Jarak antar isi', ['gap'])}><NumberInput min={0} suffix="px" value={num(get('gap'))} onCommit={(n) => onStyle({ gap: `${n}px` })} /></Row>}
        </Section>
      )}
    </div>
  );
}

function Presets({ label, items, value, onChange }) {
  const known = items.some((i) => i.value === value);
  return (
    <select aria-label={label} className={INPUT} value={known ? value : ''} onChange={(e) => onChange(e.target.value)}>
      {!known && <option value="" disabled>Bawaan template</option>}
      {items.map((i) => <option key={i.label} value={i.value}>{i.label}</option>)}
    </select>
  );
}
