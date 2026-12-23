/** "rgb(1, 2, 3)" / "rgba(…)" / "#abc" → { hex, alpha } atau null (mis. gradasi). */
export function parseColor(value) {
  const v = String(value || '').trim();
  let m = /^#([\da-f]{3,8})$/i.exec(v);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    return { hex: `#${h.slice(0, 6).toUpperCase()}`, alpha: h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1 };
  }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+)(%?))?\s*\)$/i.exec(v);
  if (!m) return v === 'transparent' ? { hex: '#FFFFFF', alpha: 0 } : null;
  const hex = [m[1], m[2], m[3]].map((n) => Math.round(Number(n)).toString(16).padStart(2, '0')).join('').toUpperCase();
  const alpha = m[4] === undefined ? 1 : Number(m[4]) / (m[5] ? 100 : 1);
  return { hex: `#${hex}`, alpha };
}

export function formatColor(hex, alpha = 1) {
  if (alpha >= 1) return hex;
  const n = (i) => parseInt(hex.slice(i, i + 2), 16);
  return `rgba(${n(1)}, ${n(3)}, ${n(5)}, ${Number(alpha.toFixed(2))})`;
}

/** Semua warna di dalam satu nilai CSS (bayangan, gradasi, garis). */
export function colorsIn(value) {
  return (String(value).match(/#[\da-f]{3,8}\b|rgba?\([^)]*\)/gi) || []).map(parseColor).filter((c) => c && c.alpha > 0);
}

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrastRatio(a, b) {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
