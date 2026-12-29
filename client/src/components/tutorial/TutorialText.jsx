import React from 'react';
import { Link } from 'react-router-dom';
import { getTutorial } from '@/data/tutorialContent';

const TOKEN = /(\[\[.+?\]\]|\*\*.+?\*\*|`[^`]+`|\(\([a-z0-9-]+\)\))/g;

/** Teks panduan dengan penanda [[tombol]], **tebal**, `sandi`, dan ((tautan)); lihat data/tutorialContent.js. */
export default function TutorialText({ children }) {
  return String(children).split(TOKEN).map((part, i) => {
    if (part.startsWith('[[')) {
      return (
        <span key={i} className="mx-0.5 rounded-md border border-line bg-sunken px-1.5 py-0.5 font-display text-[0.92em] font-semibold text-accent box-decoration-clone">
          {part.slice(2, -2)}
        </span>
      );
    }
    if (part.startsWith('**')) return <b key={i} className="font-semibold text-ink">{part.slice(2, -2)}</b>;
    if (part.startsWith('`')) return <code key={i} className="rounded bg-tab px-1.5 py-0.5 font-mono text-[0.92em] text-ink">{part.slice(1, -1)}</code>;
    if (part.startsWith('((')) {
      const target = getTutorial(part.slice(2, -2));
      return target ? (
        <Link key={i} to={`/tutorial/${target.id}`} className="font-semibold text-accent underline underline-offset-2">{target.judul}</Link>
      ) : null;
    }
    return part;
  });
}
