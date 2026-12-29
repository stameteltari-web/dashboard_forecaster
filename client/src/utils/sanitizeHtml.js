const ALLOWED_TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 'br', 'p', 'ul', 'ol', 'li']);

// Karakter tak terlihat yang terbawa dari PDF/Word (zero-width, soft hyphen, BOM, kontrol).
export function stripInvisible(text) {
  // eslint-disable-next-line no-control-regex
  return String(text || '').replace(/[\u00AD\u200B-\u200F\u2060\uFEFF\uFFFE\u0000-\u0008\u000E-\u001F]/g, '');
}

// Di HTML baris baru tampil sebagai spasi, tetapi pembuat PDF memecah poin di situ.
const flattenText = (text) => stripInvisible(text).replace(/[ \t]*[\r\n\t\v\f\u0085\u2028\u2029]+[ \t]*/g, ' ');

export function sanitizeHtml(value) {
  if (typeof value !== 'string') return value;
  const template = document.createElement('template');
  template.innerHTML = value;

  const cleanNode = (node) => {
    if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(flattenText(node.textContent));
    if (node.nodeType !== Node.ELEMENT_NODE) return document.createTextNode('');

    const tag = node.tagName.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) {
      const fragment = document.createDocumentFragment();
      // <div> yang dibuang tetap memisahkan kata sebelum dan sesudahnya.
      if (tag === 'div' && node.previousSibling) fragment.appendChild(document.createTextNode(' '));
      node.childNodes.forEach(child => fragment.appendChild(cleanNode(child)));
      return fragment;
    }

    const el = document.createElement(tag);
    node.childNodes.forEach(child => el.appendChild(cleanNode(child)));
    return el;
  };

  const fragment = document.createDocumentFragment();
  template.content.childNodes.forEach(node => fragment.appendChild(cleanNode(node)));
  const wrapper = document.createElement('div');
  wrapper.appendChild(fragment);
  return wrapper.innerHTML;
}

export function sanitizeHtmlFields(payload, fields) {
  const next = { ...payload };
  fields.forEach((field) => {
    if (Object.prototype.hasOwnProperty.call(next, field)) {
      next[field] = sanitizeHtml(next[field]);
    }
  });
  return next;
}
