import { sanitizeHtml, stripInvisible } from './sanitizeHtml';

// Teks narasi dari PDF, Word, atau template: baris yang terpotong karena lebar halaman
// disambung lagi, sedangkan pergantian paragraf dan poin menjadi <br> yang terlihat di editor.

const BULLET = /^(?:[•●▪■◦‣∙·\uF0B7\uF0A7]\s*|[-–*]\s+(?=[A-Z<]))/;
const NUMBER = /^\d{1,2}[.)]\s+/;
const ABBREVIATION = /(?:^|[\s(])(?:Kab|Kec|Kel|Prov|Jl|No|Tj|Kep|St|dr|G|P)\.$/i;
const WRAP_MAX = 160; // baris lebih panjang dari ini bukan potongan halaman

const plain = (html) => html.replace(/<[^>]*>/g, '').trim();
const escapeHtml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function endsParagraph(line, next, longest) {
  const text = plain(line);
  if (!/[.!?]["”')]?$/.test(text) || ABBREVIATION.test(text)) return false;
  if (!/^["“'(]?[A-Z0-9]/.test(plain(next))) return false;
  return text.length > WRAP_MAX || text.length < longest * 0.8;
}

function reflow(text) {
  const lines = text
    .replace(/\u00AD[ \t]*(?:\r\n|[\r\n\u2028\u2029\u0085\v\f])[ \t]*/g, '')
    .replace(/\r\n|[\r\u2028\u2029\u0085\v\f]/g, '\n')
    .split('\n')
    .map((line) => stripInvisible(line).replace(/[\s\u00A0]+/g, ' ').trim());
  const longest = Math.max(...lines.map((line) => plain(line).length));
  const numbered = NUMBER.test(plain(lines.find(Boolean) || ''));

  const paragraphs = [];
  let startNew = true;
  let prev = '';
  lines.forEach((line) => {
    if (!line) { startNew = true; return; }
    const isBullet = BULLET.test(line);
    const content = isBullet ? line.replace(BULLET, '') : line;
    if (startNew || isBullet || (numbered && NUMBER.test(plain(line))) || endsParagraph(prev, line, longest)) {
      paragraphs.push(content);
    } else {
      const last = paragraphs.length - 1;
      const hyphenated = /[a-z]-$/i.test(paragraphs[last]) && /^[a-z]/.test(content);
      const glue = hyphenated || !paragraphs[last] ? '' : ' ';
      paragraphs[last] += glue + content;
    }
    startNew = false;
    prev = line;
  });
  return paragraphs.filter((p) => plain(p)).join('<br>');
}

/** Template (HTML atau teks biasa) → HTML poin tanpa baris baru tersembunyi. */
export function cleanTemplateHtml(value) {
  const html = String(value || '')
    .replace(/<br\b[^>]*>\s*/gi, '<br>')
    .replace(/\s*(<\/?(?:p|div|ul|ol|li)\b[^>]*>)\s*/gi, '$1');
  return sanitizeHtml(/[\r\n\u2028\u2029\u0085\v\f]/.test(html) ? reflow(html) : html);
}

const SKIP = new Set(['STYLE', 'SCRIPT', 'TITLE', 'META', 'LINK', 'XML', 'TEMPLATE']);
const BLOCK = new Set(['P', 'DIV', 'LI', 'UL', 'OL', 'TR', 'TABLE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'SECTION', 'ARTICLE']);
const FORMAT = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u' };

function htmlToNarrative(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const walk = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      return escapeHtml(stripInvisible(node.nodeValue).replace(/[\s\u00A0]+/g, ' '));
    }
    if (node.nodeType !== Node.ELEMENT_NODE || SKIP.has(node.tagName)) return '';
    const style = node.getAttribute('style') || '';
    if (/mso-list:\s*ignore/i.test(style)) return ''; // simbol poin dari Word
    if (node.tagName === 'BR') return '\n';
    const inner = Array.from(node.childNodes).map(walk).join('');
    if (BLOCK.has(node.tagName)) return `\n${inner}\n`;
    const tag = FORMAT[node.tagName];
    if (!tag || !inner.trim() || (tag === 'b' && /font-weight:\s*(?:normal|400)/i.test(style))) return inner;
    // Format tidak boleh melintasi pergantian baris.
    return inner.split('\n').map((part) => (part.trim() ? `<${tag}>${part}</${tag}>` : part)).join('\n');
  };
  return walk(doc.body)
    .split('\n')
    .map((line) => line.replace(/ +/g, ' ').trim().replace(BULLET, ''))
    .filter((line) => plain(line))
    .join('<br>');
}

/** Isi clipboard / seret-lepas → HTML siap disisipkan ke editor narasi. */
export function narrativeFromClipboard(data) {
  const html = data.getData('text/html');
  const text = data.getData('text/plain');
  // Penampil PDF Firefox memberi <br role="presentation"> di tiap ujung baris; teks polosnya lebih tepat.
  const fromPdfViewer = /<br[^>]*role=["']?presentation/i.test(html);
  if (html && !(fromPdfViewer && text)) {
    const result = htmlToNarrative(html);
    if (result) return sanitizeHtml(result);
  }
  if (!text) return '';
  // Potongan satu baris: spasi di tepi dipertahankan agar kata tidak menempel.
  if (!/[\r\n\u2028\u2029\u0085\v\f]/.test(text)) return escapeHtml(stripInvisible(text).replace(/[\s\u00A0]+/g, ' '));
  return sanitizeHtml(reflow(escapeHtml(text)));
}
