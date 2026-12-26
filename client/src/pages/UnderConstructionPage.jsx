import React from 'react';
import { Link } from 'react-router-dom';

export default function UnderConstructionPage({ title, subtitle = 'Fitur ini sedang dikembangkan.', iconClass = 'fas fa-tools' }) {
  return (
    <main className="relative flex min-h-[70vh] items-center overflow-hidden px-6 sm:px-16">
      <img
        src="/supergraphic.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-24 w-[34rem] opacity-[0.08] dark:brightness-0 dark:invert"
      />
      <div className="relative max-w-xl">
        <i className={`${iconClass} text-4xl text-accent`} aria-hidden="true" />
        <h2 className="mt-5 font-display text-3xl font-bold text-ink">{title}</h2>
        <p className="mt-2 text-lg text-ink-soft">{subtitle}</p>
        <p className="mt-6 inline-block rounded-lg bg-[#FAC016] px-4 py-2 font-display text-sm font-semibold text-[#182168]">
          Belum tersedia, masih dikembangkan
        </p>
        <p className="mt-6">
          <Link to="/" className="font-display text-sm font-semibold text-accent hover:underline">Kembali ke Dashboard</Link>
        </p>
      </div>
    </main>
  );
}
