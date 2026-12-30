import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ExternalLink, PanelLeft, PanelRight, Plus, RefreshCw, X } from 'lucide-react';
import { fieldClass } from '@/components/form';
import BahanPanel from '@/components/bmkgsatu/BahanPanel';
import {
  BMKGSATU_MENU, BMKGSATU_URL, closeFrame, getFrames, loadPins, openFrame, placeFrames,
  reloadAllFrames, reloadFrame, savePins, SIDEBAR_MIN_FRAME, subscribeFrames, toBmkgSatuPath, toggleSidebar,
} from '@/utils/bmkgsatuFrames';

const PANEL_KEY = 'bmkgsatu:panel';
const ICON_BTN = 'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-semibold text-slate-600 hover:bg-sunken';

function AddPin({ onAdd, onCancel }) {
  const [label, setLabel] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  const submit = (e) => {
    e.preventDefault();
    const path = address.trim() ? toBmkgSatuPath(address) : null;
    if (!label.trim()) return setError('Isi nama pintasan.');
    if (!path) return setError(`Alamat harus dari ${BMKGSATU_URL}.`);
    return onAdd({ path, label: label.trim().slice(0, 30) });
  };
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2 border-t border-line px-3 py-2.5">
      <label className="w-44 text-[13px] font-semibold text-slate-600">Nama
        <input autoFocus value={label} onChange={(e) => setLabel(e.target.value)} className={`${fieldClass({ size: 'sm' })} mt-1`} />
      </label>
      <label className="min-w-0 flex-1 text-[13px] font-semibold text-slate-600">Alamat halaman BMKGSatu
        <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder={`${BMKGSATU_URL}/integrasi`} className={`${fieldClass({ size: 'sm' })} mt-1`} />
      </label>
      <button type="submit" className="rounded-lg bg-[#1A499A] px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-[#182168]">Tambah</button>
      <button type="button" onClick={onCancel} className={ICON_BTN}>Batal</button>
      {error && <p role="alert" className="w-full text-[13px] text-red-700">{error}</p>}
    </form>
  );
}

export default function BmkgSatuPage() {
  const { frames, active, rect, sidebar } = useSyncExternalStore(subscribeFrames, getFrames);
  const [pins, setPins] = useState(loadPins);
  const [adding, setAdding] = useState(false);
  const [panel, setPanel] = useState(() => {
    try { return (localStorage.getItem(PANEL_KEY) ?? String(window.innerWidth >= 1280)) === 'true'; } catch { return true; }
  });
  const slot = useRef(null);
  const tabBar = useRef(null);

  useEffect(() => { openFrame(getFrames().active); }, []);
  useEffect(() => { tabBar.current.querySelector('[data-aktif]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [active, pins]);
  useEffect(() => { try { localStorage.setItem(PANEL_KEY, String(panel)); } catch { /* abaikan */ } }, [panel]);

  // Bingkainya berada di App; di sini hanya ruang kosong yang letak dan ukurannya diikuti.
  useLayoutEffect(() => {
    const el = slot.current;
    const place = () => {
      const r = el.getBoundingClientRect();
      placeFrames(r.width && r.height ? { top: r.top, left: r.left, width: r.width, height: r.height } : null);
    };
    const ro = new ResizeObserver(place);
    ro.observe(el);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    place();
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      placeFrames(null);
    };
  }, []);

  const tabs = [...BMKGSATU_MENU, ...pins.filter((p) => !BMKGSATU_MENU.some((m) => m.path === p.path))];
  const isOpen = (path) => frames.some((f) => f.path === path);
  const updatePins = (next) => { setPins(next); savePins(next); };
  const removePin = (path) => { updatePins(pins.filter((p) => p.path !== path)); closeFrame(path); };

  return (
    <div className="flex h-full min-h-[480px] flex-col gap-2.5 p-2.5 sm:p-3">
      <div className="shrink-0 rounded-xl border border-line bg-surface">
        <div className="flex flex-wrap items-center gap-2 px-2 py-1.5">
          <nav ref={tabBar} aria-label="Submenu BMKGSatu" className="flex min-w-0 flex-1 basis-80 gap-1 overflow-x-auto custom-scrollbar md:flex-wrap md:overflow-visible">
            {tabs.map((t) => {
              const on = t.path === active;
              const pinned = pins.some((p) => p.path === t.path);
              return (
                <span key={t.path} data-aktif={on || undefined} className={`inline-flex shrink-0 items-center rounded-lg text-[13px] font-semibold ${on ? 'bg-[#1A499A] text-white' : 'text-slate-600 hover:bg-sunken'}`}>
                  <button type="button" aria-current={on ? 'page' : undefined} onClick={() => openFrame(t.path)} className="inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5">
                    {isOpen(t.path) && !on && <span title="Masih terbuka" className="size-1.5 rounded-full bg-emerald-600" />}
                    {t.label}
                  </button>
                  {pinned && (
                    <button type="button" aria-label={`Hapus pintasan ${t.label}`} onClick={() => removePin(t.path)} className="mr-1 rounded p-0.5 opacity-70 hover:opacity-100"><X size={13} /></button>
                  )}
                </span>
              );
            })}
            <button type="button" onClick={() => setAdding((v) => !v)} className={`${ICON_BTN} shrink-0`}><Plus size={14} /> Pintasan</button>
          </nav>
          <div className="flex items-center">
            {rect?.width >= SIDEBAR_MIN_FRAME && (
              <button type="button" aria-pressed={sidebar} onClick={toggleSidebar} title={sidebar ? 'Sembunyikan sidebar BMKGSatu' : 'Tampilkan sidebar BMKGSatu'} className={`${ICON_BTN} ${sidebar ? 'bg-sunken text-accent' : ''}`}><PanelLeft size={14} /> Sidebar</button>
            )}
            <button type="button" onClick={() => reloadFrame(active)} title="Muat ulang submenu ini. Isian yang belum dikirim akan hilang." className={ICON_BTN}><RefreshCw size={14} /> Muat ulang</button>
            <a href={BMKGSATU_URL + active} target="_blank" rel="noreferrer" title="Tab baru punya login sendiri" className={ICON_BTN}><ExternalLink size={14} /> Tab baru</a>
            <button type="button" aria-pressed={panel} onClick={() => setPanel((v) => !v)} className={`${ICON_BTN} ${panel ? 'bg-sunken text-accent' : ''}`}><PanelRight size={14} /> Bahan isian</button>
          </div>
        </div>
        {frames.length > 1 && (
          <p className="border-t border-line px-3 py-1.5 text-xs text-slate-600">
            Baru login, tetapi submenu lain masih meminta login?{' '}
            <button type="button" onClick={reloadAllFrames} className="font-semibold text-accent underline">Muat ulang semua submenu</button>
          </p>
        )}
        {adding && <AddPin onCancel={() => setAdding(false)} onAdd={(p) => { updatePins([...pins.filter((x) => x.path !== p.path), p]); setAdding(false); openFrame(p.path); }} />}
      </div>
      <div className="flex min-h-0 flex-1 gap-2.5">
        <div ref={slot} className={`min-w-0 flex-1 rounded-xl bg-sunken ${panel ? 'hidden lg:block' : ''}`} />
        {panel && <div className="min-h-0 w-full shrink-0 lg:w-80"><BahanPanel /></div>}
      </div>
    </div>
  );
}
