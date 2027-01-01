import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ChevronDown, Info, Search, TriangleAlert } from 'lucide-react';
import { CARD_CLASS, fieldClass } from '@/components/form';
import TutorialIllustration from '@/components/tutorial/TutorialIllustrations';
import TutorialText from '@/components/tutorial/TutorialText';
import { TUTORIALS, TUTORIAL_GROUPS, getTutorial } from '@/data/tutorialContent';

const MULAI = [
  ['login', 'Login', 'Masuk dan lengkapi profil'],
  ['dashboard', 'Kenali Dashboard', 'Lihat apa yang perlu dikerjakan'],
  ['harian', 'Buat produk pertama', 'Contoh: Peringatan Dini Harian'],
];

const strings = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);
const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const INDEX = TUTORIALS.map((p) => ({
  panduan: p,
  judul: norm(`${p.judul} ${p.ringkas}`),
  isi: norm(strings(p).join(' ')),
  bagian: [
    ...p.langkah.map((l, i) => ({ id: `langkah-${i + 1}`, teks: l.judul, cari: norm(strings(l).join(' ')) })),
    ...(p.masalah || []).map((m) => ({ id: 'masalah', teks: m.t, cari: norm(`${m.t} ${m.j}`) })),
  ],
}));

/** Semua kata harus ada; yang judul atau langkahnya paling cocok didahulukan, disertai langkah yang memuat kata itu. */
function searchTutorials(query) {
  const kata = norm(query).split(' ').filter(Boolean);
  if (!kata.length) return null;
  const cocok = (teks) => kata.every((k) => (k.length < 4 ? ` ${teks} `.includes(` ${k} `) || (k.length > 1 && ` ${teks}`.includes(` ${k}`)) : teks.includes(k)));
  const hasil = INDEX.filter((x) => cocok(x.isi))
    .map((x) => ({ panduan: x.panduan, bagian: x.bagian.filter((b) => cocok(b.cari)), utama: cocok(x.judul) }))
    .map((x) => ({ ...x, skor: (x.utama ? 10 : 0) + x.bagian.length, bagian: x.bagian.slice(0, 3) }))
    .sort((a, b) => b.skor - a.skor);
  // Kata yang hanya tersebar di langkah berbeda dipakai bila tidak ada yang lebih cocok.
  return hasil[0]?.skor ? hasil.filter((x) => x.skor) : hasil;
}

function SearchBox({ value, onChange, placeholder = 'Cari panduan', className = '' }) {
  return (
    <label className={`relative block ${className}`}>
      <span className="sr-only">Cari panduan</span>
      <Search size={17} className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={fieldClass({ className: '!pl-10' })} />
    </label>
  );
}

function SearchResults({ results, onPick }) {
  if (!results.length) return <p className="py-3 text-sm text-ink-soft">Tidak ada panduan yang cocok. Coba kata lain, misalnya nama produk atau tombolnya.</p>;
  return (
    <ul className="space-y-1">
      {results.map(({ panduan, bagian }) => (
        <li key={panduan.id} className="rounded-xl px-1 py-1.5">
          <Link to={`/tutorial/${panduan.id}`} onClick={onPick} className="block rounded-lg px-2 py-1 font-display text-sm font-semibold text-ink hover:bg-tab">{panduan.judul}</Link>
          {bagian.map((b) => (
            <Link key={b.teks} to={`/tutorial/${panduan.id}#${b.id}`} onClick={onPick} className="block rounded-lg px-2 py-1 text-sm text-ink-soft hover:bg-tab hover:text-ink">{b.teks}</Link>
          ))}
        </li>
      ))}
    </ul>
  );
}

function GuideList({ activeId, onPick }) {
  return TUTORIAL_GROUPS.map((g) => (
    <div key={g.id} className="mb-3 last:mb-0">
      <p className="px-2 pb-1 font-display text-xs font-semibold text-ink-soft">{g.judul}</p>
      {g.panduan.map((p) => (
        <Link
          key={p.id}
          to={`/tutorial/${p.id}`}
          onClick={onPick}
          aria-current={p.id === activeId ? 'page' : undefined}
          className={`block rounded-lg px-2 py-1.5 text-sm ${p.id === activeId ? 'bg-tab font-semibold text-ink' : 'text-ink-soft hover:bg-sunken hover:text-ink'}`}
        >
          {p.judul}
        </Link>
      ))}
    </div>
  ));
}

function Home() {
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchTutorials(query), [query]);
  return (
    <div className="mx-auto max-w-6xl">
      <div className="max-w-2xl">
        <h2 className="font-display text-2xl font-bold text-ink">Tutorial Portal Operasional</h2>
        <p className="mt-1 text-[15px] text-ink-soft">Langkah kerja tiap menu, dari login sampai produk terkirim.</p>
        <SearchBox value={query} onChange={setQuery} placeholder="Cari, misalnya: kirim sosmed" className="mt-4" />
      </div>

      {results ? (
        <div className={`${CARD_CLASS} mt-4 max-w-2xl p-3`}><SearchResults results={results} /></div>
      ) : (
        <>
          <section className={`${CARD_CLASS} mt-6 p-4 sm:p-5`}>
            <h3 className="font-display text-base font-semibold text-ink">Baru pertama kali?</h3>
            <ol className="mt-3 grid gap-3 md:grid-cols-3">
              {MULAI.map(([id, judul, info], i) => (
                <li key={id}>
                  <Link to={`/tutorial/${id}`} className="flex h-full items-center gap-3 rounded-xl border border-line bg-sunken p-3 hover:border-[#4D99D3]">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#1A499A] font-display text-sm font-bold text-white">{i + 1}</span>
                    <span><span className="block font-display text-sm font-semibold text-ink">{judul}</span><span className="block text-sm text-ink-soft">{info}</span></span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>

          {TUTORIAL_GROUPS.map((g) => (
            <section key={g.id} className="mt-6">
              <h3 className="font-display text-base font-semibold text-ink">{g.judul}</h3>
              <ul className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {g.panduan.map((p) => (
                  <li key={p.id}>
                    <Link to={`/tutorial/${p.id}`} className={`${CARD_CLASS} block h-full p-4 hover:!border-[#4D99D3]`}>
                      <span className="block font-display text-[15px] font-semibold text-ink">{p.judul}</span>
                      <span className="mt-0.5 block text-sm text-ink-soft">{p.ringkas}</span>
                      <span className="mt-2 block text-xs text-ink-soft">{p.langkah.length} {g.id === 'bantuan' ? 'topik' : 'langkah'}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
}

function Note({ tone, teks }) {
  const warn = tone === 'warning';
  const Ikon = warn ? TriangleAlert : Info;
  return (
    <div className={`mt-3 flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[15px] leading-relaxed text-ink ${warn ? 'border-amber-200 bg-amber-50' : 'border-blue-200 bg-blue-50'}`}>
      <Ikon size={18} className={`mt-1 shrink-0 ${warn ? 'text-amber-700' : 'text-accent'}`} aria-hidden="true" />
      <p><TutorialText>{teks}</TutorialText></p>
    </div>
  );
}

function StepTable({ tabel }) {
  return (
    <div className="mt-3 overflow-x-auto rounded-xl border border-line">
      <table className="w-full text-left text-sm">
        <thead className="bg-sunken font-display text-ink"><tr>{tabel.kepala.map((k) => <th key={k} className="px-3 py-2 font-semibold">{k}</th>)}</tr></thead>
        <tbody className="divide-y divide-line text-ink-soft">
          {tabel.baris.map((b) => (
            <tr key={b[0]}>{b.map((sel, i) => <td key={i} className={`px-3 py-2 align-top ${i === 0 ? 'font-semibold text-ink' : ''}`}><TutorialText>{sel}</TutorialText></td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Guide({ panduan }) {
  const [query, setQuery] = useState('');
  const [listOpen, setListOpen] = useState(false);
  const results = useMemo(() => searchTutorials(query), [query]);
  const posisi = TUTORIALS.findIndex((p) => p.id === panduan.id);
  const sebelum = TUTORIALS[posisi - 1];
  const sesudah = TUTORIALS[posisi + 1];
  const topik = panduan.id === 'masalah-umum';
  const pick = () => { setQuery(''); setListOpen(false); };

  return (
    <div className="mx-auto max-w-6xl items-start gap-6 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className={`${CARD_CLASS} mb-4 p-3 lg:sticky lg:top-4 lg:mb-0 lg:max-h-[calc(100dvh-8.5rem)] lg:overflow-y-auto`}>
        <button
          type="button"
          onClick={() => setListOpen((o) => !o)}
          aria-expanded={listOpen}
          className="flex w-full items-center justify-between gap-2 px-1 py-1 font-display text-sm font-semibold text-ink lg:hidden"
        >
          Pilih panduan <ChevronDown size={18} className={listOpen ? 'rotate-180' : ''} aria-hidden="true" />
        </button>
        <div className={`${listOpen ? 'mt-3 block' : 'hidden'} lg:mt-0 lg:block`}>
          <Link to="/tutorial" className="mb-2 flex items-center gap-1.5 px-2 text-sm font-semibold text-accent"><ArrowLeft size={15} aria-hidden="true" /> Semua panduan</Link>
          <SearchBox value={query} onChange={setQuery} className="mb-3" />
          {results ? <SearchResults results={results} onPick={pick} /> : <GuideList activeId={panduan.id} onPick={pick} />}
        </div>
      </aside>

      <article className={`${CARD_CLASS} min-w-0 p-4 sm:p-6 lg:p-8`}>
        <div className="max-w-3xl">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm text-ink-soft">{panduan.grup}</p>
              <h2 className="font-display text-2xl font-bold text-ink">{panduan.judul}</h2>
            </div>
            {panduan.path && (
              <Link to={panduan.path} className="inline-flex items-center gap-2 rounded-xl bg-[#1A499A] px-4 py-2.5 font-display text-sm font-semibold text-white hover:bg-[#182168]">
                {panduan.path === '/' ? 'Buka Dashboard' : 'Buka halaman'} <ArrowRight size={15} aria-hidden="true" />
              </Link>
            )}
          </header>
          <p className="mt-2 text-base leading-relaxed text-ink-soft">{panduan.untuk}</p>
          {(panduan.siapkan || panduan.hasil) && (
            <dl className="mt-3 space-y-1 text-[15px] text-ink-soft">
              {panduan.siapkan && <div><dt className="inline font-semibold text-ink">Siapkan: </dt><dd className="inline">{panduan.siapkan}</dd></div>}
              {panduan.hasil && <div><dt className="inline font-semibold text-ink">Hasil: </dt><dd className="inline">{panduan.hasil}</dd></div>}
            </dl>
          )}

          <ol className="mt-6 space-y-7">
            {panduan.langkah.map((l, i) => (
              <li key={l.judul} id={`langkah-${i + 1}`} className="scroll-mt-4 sm:flex sm:gap-4">
                {!topik && <span className="mb-1.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-tab font-display text-sm font-bold text-ink sm:mb-0" aria-hidden="true">{i + 1}</span>}
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-base font-semibold text-ink sm:pt-1">{l.judul}</h3>
                  {l.isi.map((t) => <p key={t} className="mt-1.5 text-[15px] leading-relaxed text-ink-soft"><TutorialText>{t}</TutorialText></p>)}
                  {l.kode && <pre className="mt-3 overflow-x-auto rounded-xl border border-line bg-sunken p-3 font-mono text-sm leading-6 text-ink">{l.kode}</pre>}
                  {l.gambar && <TutorialIllustration name={l.gambar} />}
                  {l.tabel && <StepTable tabel={l.tabel} />}
                  {l.catatan && <Note {...l.catatan} />}
                </div>
              </li>
            ))}
          </ol>

          {panduan.masalah && (
            <section id="masalah" className="mt-9 scroll-mt-4">
              <h3 className="font-display text-base font-semibold text-ink">Bila ada kendala</h3>
              <div className="mt-2 divide-y divide-line rounded-xl border border-line">
                {panduan.masalah.map((m) => (
                  <details key={m.t} className="group px-4 py-3">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-semibold text-ink [&::-webkit-details-marker]:hidden">
                      {m.t} <ChevronDown size={17} className="shrink-0 text-ink-soft group-open:rotate-180" aria-hidden="true" />
                    </summary>
                    <p className="mt-2 text-[15px] leading-relaxed text-ink-soft"><TutorialText>{m.j}</TutorialText></p>
                  </details>
                ))}
              </div>
            </section>
          )}

          <nav aria-label="Panduan lain" className="mt-9 flex flex-wrap justify-between gap-3 border-t border-line pt-4 font-display text-sm font-semibold text-accent">
            {sebelum ? <Link to={`/tutorial/${sebelum.id}`} className="inline-flex items-center gap-1.5 hover:underline"><ArrowLeft size={15} aria-hidden="true" /> {sebelum.judul}</Link> : <span />}
            {sesudah && <Link to={`/tutorial/${sesudah.id}`} className="ml-auto inline-flex items-center gap-1.5 hover:underline">{sesudah.judul} <ArrowRight size={15} aria-hidden="true" /></Link>}
          </nav>
        </div>
      </article>
    </div>
  );
}

/** Panduan pemakaian portal; publik. Isi: data/tutorialContent.js. */
export default function TutorialPage() {
  const { slug } = useParams();
  const panduan = slug ? getTutorial(slug) : null;
  const { hash, key } = useLocation();
  const top = useRef(null);

  // Isi halaman digulir di dalam MainShell, jadi posisi diatur lewat elemennya, bukan window.
  useEffect(() => {
    const el = hash ? document.getElementById(hash.slice(1)) : null;
    if (el?.id === 'masalah') el.querySelectorAll('details').forEach((d) => { d.open = true; });
    (el || top.current)?.scrollIntoView({ block: 'start' });
  }, [slug, hash, key]);

  return (
    <div ref={top} className="w-full px-3 pb-24 pt-4 sm:px-4">
      {slug && !panduan && <p className="mx-auto mb-4 max-w-6xl rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-ink">Panduan itu tidak ditemukan. Pilih dari daftar di bawah.</p>}
      {panduan ? <Guide key={panduan.id} panduan={panduan} /> : <Home />}
    </div>
  );
}
