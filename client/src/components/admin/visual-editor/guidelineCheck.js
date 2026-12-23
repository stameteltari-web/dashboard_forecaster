/** Catatan panduan identitas visual BMKG untuk slide yang sedang diedit. Hanya memberi tahu, tidak memblokir simpan. */
import { readVisualStyles } from '@/utils/ejsVisualSource';
import { BMKG_COLORS, CANVAS_H, CANVAS_W, DERIVED_COLORS, FONTS, SAFE_BOTTOM, SAFE_TOP } from './constants';
import { colorsIn, contrastRatio, parseColor } from './color';
import { describe, instances, primary, rectOf } from './visualDom';

const PALETTE = new Set([...BMKG_COLORS.map((c) => c.hex), ...DERIVED_COLORS]);
const BRAND_FONT = /poppins|nunito/i;

/** Warna latar solid di belakang teks; null bila ada gambar/gradasi/latar slide (tidak bisa dipastikan). */
function solidBackground(el) {
  for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
    const cs = node.ownerDocument.defaultView.getComputedStyle(node);
    if (cs.backgroundImage !== 'none') return null;
    const c = parseColor(cs.backgroundColor);
    if (c && c.alpha >= 0.95) return c.hex;
    if (c && c.alpha > 0) return null;
  }
  return null;
}

const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());

export function checkGuidelines(doc, source, tags) {
  const notes = [];
  if (!doc?.body) return notes;
  const add = (index, text) => { if (!notes.some((n) => n.text === text)) notes.push({ index, text }); };
  const { rules } = readVisualStyles(source);

  for (const tag of tags) {
    const isLogo = /(^|\s)logo-tab(\s|$)/.test(tag.cls);
    const isFooter = /(^|\s)footer(\s|$)/.test(tag.cls);
    if (isLogo || isFooter) {
      const el = primary(doc, tag.index);
      const r = el && rectOf(el);
      if (!r || !r.w || r.x + r.w <= 0 || r.y + r.h <= 0 || r.x >= CANVAS_W || r.y >= CANVAS_H) add(tag.index, `${isLogo ? 'Logo BMKG' : 'Footer wajib'} tidak terlihat di slide`);
    }
    const rule = tag.ve && rules[tag.ve];
    if (!rule) continue;
    const el = primary(doc, tag.index);
    if (!el) continue;
    const name = `"${describe(tag, el)}"`;
    for (const value of Object.values(rule)) {
      for (const c of colorsIn(value)) if (!PALETTE.has(c.hex)) add(tag.index, `${name}: warna ${c.hex} di luar palet BMKG`);
    }
    if (rule['font-family'] && !BRAND_FONT.test(rule['font-family'])) {
      add(tag.index, `${name}: font ${FONTS.find((f) => f.value === rule['font-family'])?.label || rule['font-family']}; panduan memakai Poppins/Nunito`);
    }
    const r = rectOf(el);
    if (!r.w || !r.h) continue;
    const isBackground = /(^|\s)background(\s|$)/.test(tag.cls) || el.closest('.background');
    const isFrame = Boolean(el.closest('.logo-tab, .footer'));
    if (!isBackground && !isFrame) {
      if (r.x < -1 || r.y < -1 || r.x + r.w > CANVAS_W + 1 || r.y + r.h > CANVAS_H + 1) add(tag.index, `${name} keluar dari kanvas`);
      const footer = doc.querySelector('.footer');
      const logo = doc.querySelector('.logo-tab');
      if (footer && r.y + r.h > CANVAS_H - SAFE_BOTTOM + 1 && r.y < CANVAS_H) add(tag.index, `${name} masuk zona footer (${SAFE_BOTTOM} px bawah)`);
      if (logo) {
        const l = rectOf(logo);
        if (r.x < l.x + l.w && r.x + r.w > l.x && r.y < l.y + l.h && r.y + r.h > l.y) add(tag.index, `${name} menutupi logo BMKG`);
        else if (r.y < SAFE_TOP - 1 && r.y + r.h > 0) add(tag.index, `${name} masuk zona atas (${SAFE_TOP} px)`);
      }
    }
    if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0 && (rule.width || rule['font-size'] || rule['letter-spacing'])) add(tag.index, `${name}: isi lebih lebar dari bidangnya`);
    if (el.scrollHeight > el.clientHeight + 4 && el.clientHeight > 0 && rule.height) add(tag.index, `${name}: isi lebih tinggi dari bidangnya`);
    if (ownText(el) && (rule.color || rule.background)) {
      const bg = solidBackground(el);
      const fg = parseColor(doc.defaultView.getComputedStyle(el).color);
      if (bg && fg && contrastRatio(fg.hex, bg) < 3) add(tag.index, `${name}: kontras teks rendah (${contrastRatio(fg.hex, bg).toFixed(1)}:1)`);
    }
  }
  // Teks bawaan yang terdorong keluar kanvas (mis. data panjang).
  for (const tag of tags) {
    if (notes.length > 20) break;
    for (const el of instances(doc, tag.index)) {
      if (!ownText(el) || el.closest('.background')) continue;
      const r = rectOf(el);
      if (r.w && r.h && (r.y + r.h > CANVAS_H + 1 || r.x + r.w > CANVAS_W + 1)) { add(tag.index, `Teks "${describe(tag, el)}" terpotong di tepi kanvas`); break; }
    }
  }
  return notes;
}
