/**
 * Pembaca & penulis kode EJS untuk editor visual infografis (fungsi murni, tanpa DOM).
 *
 * Kode EJS tetap satu-satunya sumber: posisi tag dibaca dari sumber, dan editan visual ditulis kembali ke sumber itu.
 * - annotate(): tambah data-ve-src="<nomor tag>" ke tiap tag → elemen di preview bisa dicocokkan dengan tag asalnya.
 *   Hanya untuk preview, tidak pernah disimpan.
 * - Gaya editan: atribut data-ve="eN" + aturan di <style id="style-visual">. Memakai :where() (specificity 0)
 *   supaya latar grup event (.background !important) tetap menang.
 * - Isi pengganti (ikon/teks per item di elemen berulang): <%- veGanti("g1", (kode asli)) %> + tabel VE_ISI di awal <body>.
 *   Kuncinya isi asli, bukan urutan item, sehingga tetap tepat saat data berubah.
 * - Elemen baru: di dalam <div class="visual-layer"> sebelum </body>.
 */

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const SKIP_TAGS = new Set(['html', 'head', 'body', 'script', 'style', 'title', 'link', 'meta', 'base', 'br', 'wbr']);
const TAG_RE = /<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g;

export const STYLE_ID = 'style-visual';
const STYLE_RE = /[ \t]*<style id="style-visual">([\s\S]*?)<\/style>[ \t]*\n?/;
const STYLE_NOTE = '/* Gaya dari editor visual. Satu baris per elemen; e1, e2, … = atribut data-ve. */';
const RULE_RE = /^[ \t]*:where\(\[data-ve="(e\d+)"\]\) \{([^{}]*)\}[ \t]*$/gm;
const LAYER_OPEN = '<div class="visual-layer" style="position:absolute; inset:0; pointer-events:none;">';

const fill = (n, ch) => ch.repeat(n);

/** Tutup blok EJS, komentar, dan isi style/script dengan karakter pengisi (panjang & posisi tetap). */
export function maskSource(source) {
  return String(source)
    .replace(/<%(?!%)[\s\S]*?%>/g, (m) => fill(m.length, '\u0001'))
    .replace(/<!--[\s\S]*?-->/g, (m) => fill(m.length, '\u0002'))
    .replace(/(<(style|script|title|textarea)\b[^>]*>)([\s\S]*?)(<\/\2\s*>)/gi, (m, open, name, body, close) => open + fill(body.length, '\u0002') + close);
}

function readAttr(tagText, name) {
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tagText);
  return m ? (m[1] ?? m[2]) : null;
}

/**
 * Daftar tag yang bisa dipilih. SVG dianggap satu elemen (isinya tidak dibaca).
 * Tag: { index, name, start, openEnd, closeStart, end, parent, cls, ve, type }.
 */
export function parseTags(source) {
  const src = String(source);
  const masked = maskSource(src);
  const tags = [];
  const stack = [];
  let svgDepth = 0;
  TAG_RE.lastIndex = 0;
  for (let m = TAG_RE.exec(masked); m; m = TAG_RE.exec(masked)) {
    const name = m[2].toLowerCase();
    const closing = m[1] === '/';
    const selfClosed = /\/\s*$/.test(m[3]);
    if (closing) {
      if (svgDepth > 0) {
        if (name === 'svg') svgDepth -= 1;
        if (svgDepth > 0) continue;
      }
      let at = stack.length - 1;
      while (at >= 0 && stack[at].name !== name) at -= 1;
      if (at < 0) continue;
      const open = stack[at];
      stack.length = at;
      open.closeStart = m.index;
      open.end = m.index + m[0].length;
      continue;
    }
    if (svgDepth > 0) {
      if (name === 'svg' && !selfClosed) svgDepth += 1;
      continue;
    }
    const openEnd = m.index + m[0].length;
    const raw = src.slice(m.index, openEnd);
    const tag = {
      name,
      start: m.index,
      openEnd,
      closeStart: null,
      end: null,
      index: -1,
      parent: null,
      cls: readAttr(raw, 'class') || '',
      ve: readAttr(raw, 'data-ve'),
      type: readAttr(raw, 'data-ve-type'),
    };
    const isVoid = VOID_TAGS.has(name) || (name === 'svg' && selfClosed);
    if (isVoid) {
      tag.closeStart = openEnd;
      tag.end = openEnd;
    }
    if (!SKIP_TAGS.has(name)) {
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        if (stack[i].index >= 0) { tag.parent = stack[i].index; break; }
      }
      tag.index = tags.length;
      tags.push(tag);
    }
    if (!isVoid) {
      stack.push(tag);
      if (name === 'svg') svgDepth = 1;
    }
  }
  return tags;
}

/** Sumber untuk preview: setiap tag diberi nomor. Jangan disimpan. */
export function annotate(source) {
  const src = String(source);
  const tags = parseTags(src);
  const edits = [];
  for (const t of tags) {
    const at = t.start + 1 + t.name.length;
    edits.push({ start: at, end: at, text: ` data-ve-src="${t.index}"` });
    getTextParts(src, t.index, tags).forEach((p, i) => {
      if (p.type !== 'data') return;
      // Isi asli ikut ditulis sebagai komentar agar panel bisa menampilkan & menggantinya per item.
      const value = p.swap ? `veGanti("${p.swap}", veV)` : 'veV';
      edits.push({
        start: p.start,
        end: p.end,
        text: `<% var veV = ${paren(p.text)}; %><%- veTanda("${t.index}.${i}:${p.flag}", veV) %><%${p.flag} ${value} %><!--/vx-->${p.close ? `<% ${p.close}%>` : ''}`,
      });
    });
  }
  if (!edits.length) return src;
  const at = bodyStart(src);
  edits.push({ start: at, end: at, text: MARK_CODE });
  edits.sort((a, b) => a.start - b.start);
  let out = '';
  let last = 0;
  for (const e of edits) {
    out += src.slice(last, e.start) + e.text;
    last = e.end;
  }
  return out + src.slice(last);
}

// ── Isi pengganti per item ──────────────────────────────────────────────────

const HASH_CODE = "function (v) { var s = v == null ? '' : String(v).trim(), h = 5381, i; for (i = 0; i < s.length; i += 1) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return 'h' + h.toString(36) + s.length; }";
const MARK_CODE = `<% var veTanda = function (id, v) { var s = v == null ? '' : String(v); return '<!--vx:' + id + ':' + (${HASH_CODE})(s) + ':' + encodeURIComponent(s.slice(0, 6000).replace(/[\\ud800-\\udbff]$/, '')) + '-->'; }; %>`;
const SWAP_RE = /<% \/\* Isi pengganti dari editor visual[\s\S]*?%>\n?/;
const paren = (code) => (code.includes('//') ? `(${code}\n)` : `(${code})`);

/** Posisi tepat setelah <body …>. */
function bodyStart(src) {
  const m = /<body\b[^>]*>/i.exec(maskSource(src));
  return m ? m.index + m[0].length : 0;
}

/** { g1: { <kunci isi asli>: { asli, isi } } }; null bila blok diubah tangan sehingga tidak terbaca. */
export function readSwaps(source) {
  const block = SWAP_RE.exec(String(source));
  if (!block) return {};
  try { return JSON.parse(/var VE_ISI = (.*);\n/.exec(block[0])[1]); } catch { return null; }
}

function writeSwaps(source, swaps) {
  const src = String(source);
  // < > % di-escape supaya isi tidak pernah menutup blok EJS atau terbaca sebagai tag.
  const json = JSON.stringify(swaps).replace(/[<>%\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  const block = Object.keys(swaps).length
    ? `<% /* Isi pengganti dari editor visual. Dipakai hanya bila isi aslinya persis sama. */\n  var VE_ISI = ${json};\n  var veKunci = ${HASH_CODE};\n  var veGanti = function (id, v) { var m = (VE_ISI[id] || {})[veKunci(v)]; return m ? m.isi : v; }; %>\n`
    : '';
  if (SWAP_RE.test(src)) return src.replace(SWAP_RE, () => block);
  const at = bodyStart(src);
  return src.slice(0, at) + block + src.slice(at);
}

/** Ganti isi satu item. item = { index, part, hash, original }; isi null = kembali ke asli. */
export function setSwap(source, item, isi) {
  const src = String(source);
  const swaps = readSwaps(src);
  const part = getTextParts(src, item.index)[item.part];
  if (!swaps || part?.type !== 'data') return source;
  let id = part.swap;
  if (!id) {
    if (isi === null) return source;
    const used = [...Object.keys(swaps), ...[...src.matchAll(/veGanti\("(g\d+)"/g)].map((m) => m[1])].map((k) => Number(k.slice(1)));
    id = `g${Math.max(0, ...used) + 1}`;
  }
  const map = { ...(swaps[id] || {}) };
  if (isi === null) delete map[item.hash];
  else map[item.hash] = { asli: item.original.length < 4000 ? item.original : '', isi };
  const next = { ...swaps, [id]: map };
  let code = `veGanti("${id}", ${paren(part.text)})`;
  if (!Object.keys(map).length) {
    delete next[id];
    code = part.text;
  }
  return writeSwaps(`${src.slice(0, part.start)}<%${part.flag} ${code} ${part.close}%>${src.slice(part.end)}`, next);
}

// ── Gaya ────────────────────────────────────────────────────────────────────

/** Nilai CSS dari panel: buang karakter yang bisa keluar dari aturan atau menjadi kode EJS/HTML. */
export function cleanCssValue(value) {
  return String(value ?? '').replace(/[<>{};\\@\n\r]/g, '').replace(/!\s*important/gi, '').replace(/\/\*|\*\//g, '').trim();
}

function splitDeclarations(body) {
  const out = {};
  for (const part of body.split(';')) {
    const at = part.indexOf(':');
    if (at < 0) continue;
    const prop = part.slice(0, at).trim();
    const value = part.slice(at + 1).replace(/!\s*important/gi, '').trim();
    if (prop && value) out[prop] = value;
  }
  return out;
}

/** { rules: { e1: { color: '#fff' } }, extra: 'CSS lain yang ditulis tangan' } */
export function readVisualStyles(source) {
  const m = STYLE_RE.exec(String(source));
  if (!m) return { rules: {}, extra: '' };
  const rules = {};
  const extra = m[1]
    .replace(STYLE_NOTE, '')
    .replace(RULE_RE, (all, key, body) => {
      rules[key] = { ...(rules[key] || {}), ...splitDeclarations(body) };
      return '';
    })
    .trim();
  return { rules, extra };
}

/** Isi CSS blok style-visual. */
export function buildVisualCss({ rules, extra }) {
  const keys = Object.keys(rules).filter((k) => Object.keys(rules[k]).length > 0).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  const lines = keys.map((k) => `  :where([data-ve="${k}"]) { ${Object.entries(rules[k]).map(([p, v]) => `${p}: ${v} !important;`).join(' ')} }`);
  if (extra) lines.push(`  ${extra}`);
  return lines.join('\n');
}

function writeVisualStyles(source, styles) {
  const css = buildVisualCss(styles);
  const src = String(source);
  const block = css ? `<style id="${STYLE_ID}">\n  ${STYLE_NOTE}\n${css}\n</style>\n` : '';
  if (STYLE_RE.test(src)) return src.replace(STYLE_RE, () => block);
  if (!block) return src;
  const masked = maskSource(src);
  let at = masked.toLowerCase().lastIndexOf('</head>');
  if (at < 0) at = Math.max(0, masked.search(/<body\b/i));
  return src.slice(0, at) + block + src.slice(at);
}

function nextKey(source) {
  let max = 0;
  for (const m of String(source).matchAll(/data-ve="e(\d+)"/g)) max = Math.max(max, Number(m[1]));
  return `e${max + 1}`;
}

/**
 * Ubah gaya beberapa tag. patches: [{ index, styles: { prop: nilai | null } }]; null/'' = kembali ke gaya asli.
 */
export function setStyles(source, patches) {
  let src = String(source);
  const styles = readVisualStyles(src);
  for (const { index, styles: patch } of patches) {
    const tag = parseTags(src)[index];
    if (!tag) continue;
    let key = tag.ve;
    if (!key) {
      if (!Object.values(patch).some((v) => v !== null && v !== '')) continue;
      key = nextKey(src);
      const at = tag.start + 1 + tag.name.length;
      src = `${src.slice(0, at)} data-ve="${key}"${src.slice(at)}`;
    }
    const rule = { ...(styles.rules[key] || {}) };
    for (const [prop, value] of Object.entries(patch)) {
      const clean = value === null ? '' : cleanCssValue(value);
      if (clean) rule[prop] = clean; else delete rule[prop];
    }
    if (Object.keys(rule).length) styles.rules[key] = rule; else delete styles.rules[key];
  }
  return writeVisualStyles(src, styles);
}

/** Hapus semua editan gaya satu tag (elemen buatan editor: gaya dasarnya ikut hilang, jadi jangan dipakai untuk itu). */
export function clearStyles(source, index) {
  const tag = parseTags(source)[index];
  if (!tag?.ve) return source;
  const styles = readVisualStyles(source);
  delete styles.rules[tag.ve];
  const open = source.slice(tag.start, tag.openEnd).replace(` data-ve="${tag.ve}"`, '');
  return writeVisualStyles(source.slice(0, tag.start) + open + source.slice(tag.openEnd), styles);
}

/** Sumber tanpa gaya visual & tanda data-ve. Dua sumber dengan kerangka sama cukup ditambal di DOM tanpa render ulang. */
export function skeleton(source) {
  return String(source).replace(STYLE_RE, '').replace(/ data-ve="e\d+"/g, '');
}

// ── Teks ────────────────────────────────────────────────────────────────────

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '©', middot: '·', ndash: '–', mdash: '—', deg: '°', bull: '•', hellip: '…' };
export function decodeText(html) {
  return String(html).replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, code) => {
    if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? all;
    const n = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all;
  });
}
/** Teks pengguna → HTML aman. '<%' menjadi '&lt;%' sehingga tidak pernah dijalankan sebagai kode. */
export function encodeText(text) {
  return String(text).replace(/\r/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\u00a0/g, '&nbsp;')
    .replace(/\n/g, '<br/>');
}

/**
 * Isi langsung satu tag: [{ type: 'text'|'data'|'code'|'child', start, end, text }].
 * 'data' juga membawa flag (= atau -), close (penanda pangkas spasi), dan swap (id isi pengganti).
 * 'text' = teks statis (baris baru = <br>), 'data' = <%= … %>, 'code' = logika EJS, 'child' = elemen lain.
 */
export function getTextParts(source, index, knownTags) {
  const src = String(source);
  const tags = knownTags || parseTags(src);
  const tag = tags[index];
  if (!tag || tag.closeStart === null || VOID_TAGS.has(tag.name) || tag.name === 'svg') return [];
  const children = tags.filter((t) => t.parent === index && t.end !== null).sort((a, b) => a.start - b.start);
  const parts = [];
  const pushText = (start, end) => {
    if (end <= start) return;
    const raw = src.slice(start, end);
    if (!raw.replace(/<br\s*\/?>/gi, '').replace(/<!--[\s\S]*?-->/g, '').trim()) return;
    if (/<!--/.test(raw)) return;
    // Spasi tepi milik kode (indentasi) dipertahankan di luar bagian yang diedit.
    const lead = raw.match(/^\s*/)[0].length;
    const tail = raw.match(/\s*$/)[0].length;
    const text = decodeText(raw.slice(lead, raw.length - tail).replace(/\s*\n\s*/g, ' ').replace(/\s*<br\s*\/?>\s*/gi, '\n'));
    parts.push({ type: 'text', start: start + lead, end: end - tail, text });
  };
  const readRange = (from, to) => {
    let last = from;
    for (const m of src.slice(from, to).matchAll(/<%(?!%)([\s\S]*?)%>/g)) {
      const at = from + m.index;
      pushText(last, at);
      const data = /^([=-])([\s\S]*?)([-_]?)$/.exec(m[1]);
      if (data) {
        const code = data[2].trim().replace(/;$/, '');
        const swap = /^veGanti\("(g\d+)", \(([\s\S]*)\)\)$/.exec(code);
        parts.push({ type: 'data', start: at, end: at + m[0].length, text: (swap ? swap[2] : code).trim(), flag: data[1], close: data[3], swap: swap ? swap[1] : null });
      } else parts.push({ type: 'code', start: at, end: at + m[0].length, text: '' });
      last = at + m[0].length;
    }
    pushText(last, to);
  };
  let pos = tag.openEnd;
  for (const c of children) {
    if (c.start < pos) continue;
    readRange(pos, c.start);
    parts.push({ type: 'child', start: c.start, end: c.end, text: '' });
    pos = c.end;
  }
  readRange(pos, tag.closeStart);
  return parts;
}

/** Ganti satu bagian teks statis (nomor urut dari getTextParts). */
export function setTextPart(source, index, partIndex, text) {
  const part = getTextParts(source, index)[partIndex];
  if (!part || part.type !== 'text' || part.text === text) return source;
  return source.slice(0, part.start) + encodeText(text) + source.slice(part.end);
}

// ── Elemen baru ─────────────────────────────────────────────────────────────

const isLayer = (t) => /(^|\s)visual-layer(\s|$)/.test(t.cls);

/** true bila tag dibuat oleh editor visual (boleh dihapus sungguhan). */
export function isOwnElement(tags, index) {
  const t = tags[index];
  return Boolean(t && t.parent !== null && t.type && isLayer(tags[t.parent]));
}

function ensureLayer(source) {
  if (parseTags(source).some(isLayer)) return source;
  const at = maskSource(source).toLowerCase().lastIndexOf('</body>');
  const block = `  <!-- Elemen dari editor visual -->\n  ${LAYER_OPEN}\n  </div>\n`;
  return at < 0 ? `${source}\n${block}` : source.slice(0, at) + block + source.slice(at);
}

/**
 * Tambah elemen. html = markup tepercaya buatan editor (teks sudah di-encode) dengan penanda %VE% di tag pembukanya.
 * Hasil: { source, index } (index = nomor tag elemen baru).
 */
export function addElement(source, html, styles) {
  let src = ensureLayer(source);
  const key = nextKey(src);
  const layer = parseTags(src).find(isLayer);
  const lineStart = src.lastIndexOf('\n', layer.closeStart - 1) + 1;
  const at = src.slice(lineStart, layer.closeStart).trim() ? layer.closeStart : lineStart;
  src = `${src.slice(0, at)}    ${html.replace('%VE%', `data-ve="${key}"`)}\n${src.slice(at)}`;
  const index = parseTags(src).findIndex((t) => t.ve === key);
  return { source: setStyles(src, [{ index, styles }]), index };
}

export function removeElement(source, index) {
  const tags = parseTags(source);
  if (!isOwnElement(tags, index)) return source;
  const tag = tags[index];
  const styles = readVisualStyles(source);
  delete styles.rules[tag.ve];
  let start = tag.start;
  while (start > 0 && /[ \t]/.test(source[start - 1])) start -= 1;
  const end = source[tag.end] === '\n' ? tag.end + 1 : tag.end;
  return writeVisualStyles(source.slice(0, start) + source.slice(end), styles);
}

export function duplicateElement(source, index, stylePatch = {}) {
  const tags = parseTags(source);
  if (!isOwnElement(tags, index)) return { source, index };
  const tag = tags[index];
  const html = source.slice(tag.start, tag.end).replace(`data-ve="${tag.ve}"`, '%VE%');
  return addElement(source, html, { ...(readVisualStyles(source).rules[tag.ve] || {}), ...stylePatch });
}
