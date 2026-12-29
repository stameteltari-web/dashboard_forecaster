import { sanitizeHtml } from './sanitizeHtml';

// Kalimat berisi "waspada" (waspadai, diwaspadai, kewaspadaan, ...) adalah himbauan,
// jadi tidak ditulis di Dinamika Atmosfer.
const WASPADA = /waspada/i;
const ABBREVIATION = /(?:^|[\s(])(?:Kab|Kec|Kel|Prov|Jl|No|Tj|Kep|St|dr|G|P)\.$/i;
const SENTENCE_GAP = /([.!?](?:<\/[a-z]+>)*)(?:\s|&nbsp;)+(?=(?:<[a-z]+>)*["“(]?[A-Z0-9])/g;

const plainText = (html) => (new DOMParser().parseFromString(html, 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim();
const isBalanced = (html) => ['b', 'strong', 'i', 'em', 'u']
  .every((tag) => html.split(`<${tag}>`).length === html.split(`</${tag}>`).length);

function splitSentences(html) {
  const sentences = [];
  html.replace(SENTENCE_GAP, '$1\n').split('\n').forEach((part) => {
    const last = sentences.length - 1;
    if (last >= 0 && ABBREVIATION.test(plainText(sentences[last]))) sentences[last] += ` ${part}`;
    else sentences.push(part);
  });
  // Format tebal/miring yang melintasi kalimat: jangan dipotong.
  return sentences.every(isBalanced) ? sentences : [html];
}

/** Kalimat "waspada" di poin Dinamika Atmosfer: [{ html, text }]. */
export function findWaspada(points) {
  return points.flatMap((p) => splitPoint(p.html).moved).map((html) => ({ html, text: plainText(html) }));
}

function splitPoint(html) {
  if (!WASPADA.test(html || '')) return { kept: html, moved: [] };
  const moved = [];
  const kept = sanitizeHtml(html)
    .split(/<br>|<\/?(?:p|ul|ol|li)>/)
    .map((line) => splitSentences(line)
      .filter((s) => {
        if (!WASPADA.test(plainText(s))) return true;
        moved.push(s.trim());
        return false;
      })
      .join(' ')
      .trim())
    .filter((line) => plainText(line))
    .join('<br>');
  return { kept, moved };
}

/** Pindahkan kalimat "waspada" ke Himbauan; kalimat lain dalam poin yang sama tetap di Dinamika. */
export function moveWaspada(dinamikaPoints, himbauanPoints) {
  const dinamika = [];
  const himbauan = [...himbauanPoints];
  const existing = new Set(himbauanPoints.map((p) => plainText(p.html || '').toLowerCase()));
  dinamikaPoints.forEach((point) => {
    const { kept, moved } = splitPoint(point.html);
    if (!moved.length) { dinamika.push(point); return; }
    if (kept) dinamika.push({ ...point, html: kept });
    moved.forEach((html, i) => {
      const key = plainText(html).toLowerCase();
      if (existing.has(key)) return; // sudah ada di Himbauan
      existing.add(key);
      himbauan.push({ id: `w_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`, html });
    });
  });
  return { dinamikaPoints: dinamika, himbauanPoints: himbauan };
}
