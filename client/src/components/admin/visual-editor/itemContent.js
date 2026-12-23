/** Isi per item pada elemen berulang: baca penanda di preview (lihat annotate) dan buat markup penggantinya. */
import api from '@/api/client';
import { getTextParts, readSwaps } from '@/utils/ejsVisualSource';
import { instances, textOf } from './visualDom';
import { parseColor } from './color';

const MARK_RE = /^vx:(\d+)\.(\d+):([=-]):(\w+):([\s\S]*)$/;
const decode = (s) => { try { return decodeURIComponent(s); } catch { return ''; } };
const isIcon = (html) => /^\s*<(svg|img)\b/i.test(html);
const attr = (html, name) => new RegExp(`^\\s*<svg\\b[^>]*\\s${name}="([^"]*)"`, 'i').exec(html)?.[1] || '';

function labelOf(node, doc) {
  for (let el = node.parentElement; el && el !== doc.body; el = el.parentElement) {
    const text = textOf(el);
    if (text) return text.length > 44 ? `${text.slice(0, 44)}…` : text;
  }
  return 'Tanpa teks';
}

function describeIcon(original, comment) {
  const el = comment.nextSibling?.nodeType === 1 ? comment.nextSibling : null;
  const r = el?.getBoundingClientRect();
  const cs = el && el.ownerDocument.defaultView.getComputedStyle(el);
  const stroke = parseColor(attr(original, 'stroke'));
  return {
    color: stroke?.alpha ? stroke.hex : '#1A499A',
    strokeWidth: attr(original, 'stroke-width') || '2',
    className: attr(original, 'class'),
    style: attr(original, 'style'),
    width: Math.round(r?.width || 40),
    height: Math.round(r?.height || 40),
    display: cs?.display && cs.display !== 'inline' ? cs.display : 'inline-block',
    margin: cs?.margin || '0px',
  };
}

/**
 * Isi yang bisa diganti di dalam elemen terpilih, satu butir per isi asli yang berbeda.
 * Ikon selalu ditawarkan; teks data hanya pada elemen berulang.
 */
export function readItems(doc, source, tags, index) {
  const swaps = readSwaps(source);
  if (!swaps) return [];
  const items = new Map();
  const swapIds = new Map();
  for (const root of instances(doc, index)) {
    const walker = doc.createTreeWalker(root, 128 /* SHOW_COMMENT */);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const m = MARK_RE.exec(node.data);
      if (!m) continue;
      const [, tagNo, part, flag, hash, encoded] = m;
      const slot = `${tagNo}.${part}`;
      if (!swapIds.has(slot)) swapIds.set(slot, getTextParts(source, Number(tagNo), tags)[part]?.swap || null);
      const swap = swaps[swapIds.get(slot)]?.[hash];
      const original = decode(encoded);
      const kind = flag === '-' ? 'ikon' : 'teks';
      if (kind === 'ikon' ? !(isIcon(original) || swap) : !original.trim() || instances(doc, Number(tagNo)).length < 2) continue;
      const key = `${slot}:${hash}`;
      const found = items.get(key);
      if (found) { found.count += 1; continue; }
      items.set(key, {
        key, index: Number(tagNo), part: Number(part), hash, kind, original, replacement: swap ? swap.isi : null, count: 1, label: labelOf(node, doc),
        ...(kind === 'ikon' ? describeIcon(original, node) : {}),
      });
    }
  }
  // Pengganti yang isi aslinya sedang tidak muncul pada data uji ini tetap bisa dikembalikan.
  for (const [slot, id] of swapIds) {
    const [tagNo, part] = slot.split('.').map(Number);
    for (const [hash, swap] of Object.entries(swaps[id] || {})) {
      const key = `${slot}:${hash}`;
      if (!items.has(key)) items.set(key, { key, index: tagNo, part, hash, kind: isIcon(swap.asli) || isIcon(swap.isi) ? 'ikon' : 'teks', original: swap.asli, replacement: swap.isi, count: 0, label: 'Tidak muncul pada data ini' });
    }
  }
  return [...items.values()];
}

/** SVG/gambar sebagai gambar pratinjau (tidak pernah disisipkan langsung ke halaman admin). */
export function svgPreviewUrl(html) {
  const file = /visual-asset:([A-Za-z0-9_.-]+)/.exec(html)?.[1];
  if (file) return api.infographicImageUrl(file);
  if (!/^\s*<svg\b/i.test(html)) return /^\s*<img\b[^>]*\ssrc="(data:image\/[^"]+)"/i.exec(html)?.[1] || '';
  const svg = /\sxmlns=/.test(html) ? html : html.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  return `data:image/svg+xml,${encodeURIComponent(svg.trim())}`;
}

/** Ikon Lucide dengan ukuran, kelas, dan tebal garis ikon yang digantikan. */
export function lucideMarkup(outerHtml, color, entry) {
  return outerHtml
    .replace(/ (class|aria-hidden|width|height|stroke-width)="[^"]*"/g, (all, name, offset) => (offset < outerHtml.indexOf('>') || name === 'class' ? '' : all))
    .replace(/currentColor/g, color)
    .replace(/<svg\b/, `<svg width="${entry.width}" height="${entry.height}" stroke-width="${entry.strokeWidth}"${entry.className ? ` class="${entry.className}"` : ''}${entry.style ? ` style="${entry.style}"` : ''}`)
    .replace(/\s*\n\s*/g, '');
}

export const imageMarkup = (file, entry) => `<img src="visual-asset:${file}" alt="" style="width:${entry.width}px; height:${entry.height}px; object-fit:contain; flex:none; display:${entry.display}; margin:${entry.margin};"/>`;
