/** Operasi pada dokumen preview (iframe) editor visual: pencarian elemen, pengukuran, dan gaya sementara saat diseret. */
import api from '@/api/client';
import { STYLE_ID, buildVisualCss, parseTags, readVisualStyles } from '@/utils/ejsVisualSource';

export const instances = (doc, index) => (doc ? [...doc.querySelectorAll(`[data-ve-src="${index}"]`)] : []);
export const indexOf = (el) => Number(el.getAttribute('data-ve-src'));

/** Elemen acuan: yang pertama tampil. */
export function primary(doc, index) {
  const list = instances(doc, index);
  return list.find((el) => el.getBoundingClientRect().width > 0) || list[0] || null;
}

export function rectOf(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}

/** Samakan tanda data-ve & blok gaya visual di preview dengan sumber, tanpa render ulang di server. */
export function syncVisual(doc, source) {
  for (const t of parseTags(source)) {
    for (const el of instances(doc, t.index)) {
      if (t.ve) { if (el.getAttribute('data-ve') !== t.ve) el.setAttribute('data-ve', t.ve); } else el.removeAttribute('data-ve');
    }
  }
  let style = doc.getElementById(STYLE_ID);
  if (!style) {
    style = doc.createElement('style');
    style.id = STYLE_ID;
    (doc.head || doc.documentElement).appendChild(style);
  }
  const css = buildVisualCss(readVisualStyles(source)).replace(/visual-asset:([A-Za-z0-9_.-]+)/g, (all, name) => api.infographicImageUrl(name));
  if (style.textContent !== css) style.textContent = css;
}

export function readTranslate(el) {
  const value = el.ownerDocument.defaultView.getComputedStyle(el).translate;
  if (!value || value === 'none') return [0, 0];
  const [x, y] = value.split(' ').map((v) => parseFloat(v) || 0);
  return [x, y || 0];
}

const px = (n) => `${Math.round(n)}px`;

/** Gaya sementara (inline) pada semua kemunculan elemen. Kembalikan fungsi untuk membatalkannya. */
export function applyLive(doc, index, styles) {
  const restore = instances(doc, index).map((el) => {
    const before = el.getAttribute('style');
    for (const [p, v] of Object.entries(styles)) el.style.setProperty(p, v, 'important');
    return () => (before === null ? el.removeAttribute('style') : el.setAttribute('style', before));
  });
  return () => restore.forEach((fn) => fn());
}

/** translate tidak berlaku untuk elemen inline. */
function inlineFix(el) {
  return el.ownerDocument.defaultView.getComputedStyle(el).display === 'inline' && !/^(img|svg)$/i.test(el.tagName) ? { display: 'inline-block' } : {};
}

export function movePatch(el, dx, dy) {
  const [tx, ty] = readTranslate(el);
  return { translate: `${px(tx + dx)} ${px(ty + dy)}`, ...inlineFix(el) };
}

/**
 * Gaya agar elemen menempati target { x, y, w?, h? }. Ukuran diterapkan sementara lalu posisinya diukur ulang,
 * sehingga tepi yang tidak diseret tetap di tempat walau elemen menempel ke kanan/bawah atau berada di flex/grid.
 */
export function resizePatch(doc, index, target) {
  const el = primary(doc, index);
  if (!el) return {};
  const parent = el.parentElement ? doc.defaultView.getComputedStyle(el.parentElement).display : '';
  const patch = { ...inlineFix(el), 'box-sizing': 'border-box' };
  if (target.w !== undefined) Object.assign(patch, { width: px(Math.max(4, target.w)), 'min-width': '0px', 'max-width': 'none' });
  if (target.h !== undefined) Object.assign(patch, { height: px(Math.max(4, target.h)), 'min-height': '0px', 'max-height': 'none' });
  if (parent.includes('flex')) patch.flex = 'none';
  const undo = applyLive(doc, index, patch);
  const now = rectOf(el);
  const [tx, ty] = readTranslate(el);
  undo();
  const x = tx + (target.x - now.x);
  const y = ty + (target.y - now.y);
  if (Math.round(x) || Math.round(y) || Math.round(tx) || Math.round(ty)) patch.translate = `${px(x)} ${px(y)}`;
  return patch;
}

export const isLocked = (tags, index, unlocked) => {
  for (let t = tags[index]; t; t = t.parent === null ? null : tags[t.parent]) {
    if (unlocked[t.index] === true) return false;
    if (unlocked[t.index] === false || /(^|\s)(logo-tab|footer|background)(\s|$)/.test(t.cls)) return true;
  }
  return false;
};

export function textOf(el) {
  if (!el) return '';
  const walker = el.ownerDocument.createTreeWalker(el, 4 /* SHOW_TEXT */);
  let text = '';
  while (text.length < 60 && walker.nextNode()) text = `${text} ${walker.currentNode.textContent}`.replace(/\s+/g, ' ').trim();
  return text;
}

/** Nama elemen yang mudah dikenali untuk daftar layer. */
export function describe(tag, el) {
  const cls = ` ${tag.cls} `;
  if (cls.includes(' logo-tab ')) return 'Logo BMKG';
  if (cls.includes(' footer ')) return 'Footer';
  if (cls.includes(' background ')) return 'Background';
  if (tag.type === 'kotak' || tag.type === 'lingkaran' || tag.type === 'garis') return tag.type[0].toUpperCase() + tag.type.slice(1);
  if (tag.name === 'img') return 'Gambar';
  if (tag.name === 'svg') return tag.type === 'ikon' ? 'Ikon' : 'Ikon / grafik';
  const text = textOf(el);
  if (text) return text.length > 34 ? `${text.slice(0, 34)}…` : text;
  return tag.cls.replace(/<%[\s\S]*?%>/g, '').trim().split(/\s+/)[0] || 'Bidang';
}
