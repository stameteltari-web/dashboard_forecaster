import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, Undo2 } from 'lucide-react';
import api from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { Button, fieldClass } from '@/components/form';
import { PARTS, PART_LABEL, askFrame, groupByLevel, needsObservation, partText, summarize, undoData } from '@/utils/bmkgsatuBridge';

const PING_MS = 3000;
const SCRIPT_URL = `/api/bmkgsatu/skrip/${window.location.protocol.replace(':', '')}/bmkgsatu.user.js`;
const SEARCH_FROM = 8; // kotak cari muncul mulai jumlah template ini
const names = (ids) => ids.map((id) => PART_LABEL[id]).join(', ');

function InstallGuide({ update }) {
  if (update) {
    return (
      <p className="border-b border-line bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
        Skrip penghubung versi baru tersedia. <a href={SCRIPT_URL} target="_blank" rel="noreferrer" className="font-semibold underline">Perbarui skrip</a>, lalu muat ulang halaman ini.
      </p>
    );
  }
  return (
    <section className="border-b border-line px-4 py-3 text-[13px] text-slate-700">
      <h3 className="font-semibold text-ink">Skrip penghubung belum terdeteksi</h3>
      <p className="mt-1">Skrip ini mengisi formulir Sinoptik dari template. Pasang sekali di browser ini:</p>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5">
        <li>Pasang ekstensi <a href="https://www.tampermonkey.net/" target="_blank" rel="noreferrer" className="font-semibold text-accent underline">Tampermonkey</a>. Di Chrome atau Edge, buka detail ekstensinya dan izinkan skrip pengguna bila diminta.</li>
        <li><a href={SCRIPT_URL} target="_blank" rel="noreferrer" className="font-semibold text-accent underline">Pasang skrip penghubung</a>, lalu klik <b>Install</b>.</li>
        <li>Muat ulang halaman portal ini.</li>
      </ol>
      <p className="mt-2 text-xs text-slate-600">Skrip hanya aktif di BMKGSatu yang dibuka dari portal ini. Tombol kirim tetap Anda tekan sendiri.</p>
    </section>
  );
}

/** Simpan isian formulir yang sedang terbuka sebagai template baru, atau ubah nama template. */
function SaveForm({ draft, isAdmin, onSave, onCancel }) {
  const [name, setName] = useState(draft.name || '');
  const [shared, setShared] = useState(false);
  const available = draft.data ? PARTS.filter((p) => partText(p.id, draft.data[p.id])) : [];
  const [picked, setPicked] = useState(() => available.map((p) => p.id));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return setError('Isi nama template.');
    if (draft.data && !picked.length) return setError('Pilih minimal satu bagian.');
    setBusy(true);
    try {
      await onSave(draft.id
        ? { id: draft.id, name: name.trim() }
        : { name: name.trim(), shared, data: Object.fromEntries(picked.map((id) => [id, draft.data[id]])) });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
    return undefined;
  };

  return (
    <form onSubmit={submit} className="space-y-2.5 border-b border-line bg-sunken px-4 py-3 text-[13px]">
      <label className="block font-semibold text-slate-600">Nama template
        <input autoFocus maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="mis. Cb sore, hujan ringan" className={`${fieldClass({ size: 'sm' })} mt-1`} />
      </label>
      {draft.data && (
        <fieldset className="space-y-1.5">
          <legend className="mb-1 font-semibold text-slate-600">Bagian yang disimpan</legend>
          {available.map((p) => (
            <label key={p.id} className="flex items-start gap-2">
              <input type="checkbox" className="mt-0.5" checked={picked.includes(p.id)} onChange={() => setPicked((v) => (v.includes(p.id) ? v.filter((x) => x !== p.id) : [...v, p.id]))} />
              <span className="min-w-0"><span className="font-semibold text-ink">{p.label}</span><span className="block text-xs text-slate-600">{partText(p.id, draft.data[p.id])}</span></span>
            </label>
          ))}
        </fieldset>
      )}
      {draft.data && isAdmin && (
        <label className="flex items-center gap-2"><input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} /> Template bersama untuk semua akun</label>
      )}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={busy}>Simpan</Button>
        <Button variant="ghost" size="sm" onClick={onCancel}>Batal</Button>
      </div>
    </form>
  );
}

function TemplateRow({ item, canFill, canEdit, onFill, onRename, onDelete }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <li className="border-t border-line px-4 py-2.5 first:border-t-0">
      <div className="flex items-center gap-1.5">
        <p className="min-w-0 flex-1 break-words text-[13px] font-semibold text-ink">{item.name}</p>
        {canEdit && !confirming && (
          <>
            <button type="button" aria-label={`Ubah nama ${item.name}`} onClick={() => onRename(item)} className="rounded p-1 text-slate-500 hover:bg-sunken"><Pencil size={13} /></button>
            <button type="button" aria-label={`Hapus ${item.name}`} onClick={() => setConfirming(true)} className="rounded p-1 text-slate-500 hover:bg-sunken"><Trash2 size={13} /></button>
          </>
        )}
        {!confirming && <Button size="sm" disabled={!canFill} aria-label={`Isi formulir dengan ${item.name}`} onClick={() => onFill(item)}>Isi</Button>}
      </div>
      <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{summarize(item.data)}</p>
      {confirming && (
        <div className="mt-2 flex items-center gap-2 text-[13px]">
          <span className="flex-1">Hapus template ini?</span>
          <Button variant="danger" size="sm" onClick={() => onDelete(item)}>Hapus</Button>
          <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>Batal</Button>
        </div>
      )}
    </li>
  );
}

export default function TemplatePanel() {
  const { user } = useAuth();
  const isAdmin = [user?.role, ...(user?.roles || [])].some((r) => r === 'admin' || r === 'superadmin');
  const [store, setStore] = useState(null); // { ready, items, scriptVersion }
  const [link, setLink] = useState(undefined); // undefined = memeriksa, null = tidak terpasang, { versi, formulir }
  const [draft, setDraft] = useState(null);
  const [notice, setNotice] = useState(null); // { tone, text, undo? }
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [managing, setManaging] = useState(false);

  const load = useCallback(async () => {
    try {
      setStore(await api.getBmkgsatuTemplates());
    } catch (err) {
      setNotice({ tone: 'error', text: err.message });
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    let alive = true;
    let timer = null;
    let missed = 0;
    const ping = async () => {
      const res = await askFrame('ping');
      if (!alive) return;
      missed = res ? 0 : missed + 1;
      // Bingkai yang baru dimuat belum bisa menjawab; baru dianggap belum terpasang setelah 3 kali.
      if (res) setLink({ versi: res.versi, formulir: res.formulir });
      else if (missed >= 3) setLink(null);
      timer = setTimeout(ping, PING_MS);
    };
    ping();
    return () => { alive = false; clearTimeout(timer); };
  }, []);

  const fill = async (data, name) => {
    setBusy(true);
    const res = await askFrame('isi', data, 6000);
    setBusy(false);
    if (!res?.ok) return setNotice({ tone: 'error', text: res?.pesan || 'BMKGSatu tidak menjawab. Muat ulang submenu lalu coba lagi.' });
    const problems = [
      res.dilewati.length && `Terkunci di formulir, tidak diisi: ${names(res.dilewati)}.`,
      res.berbeda.length && `Tidak terisi persis, periksa: ${names(res.berbeda)}.`,
    ].filter(Boolean).join(' ');
    return setNotice({
      tone: problems ? 'warning' : 'success',
      text: `${name ? `"${name}" diisikan.` : 'Isian sebelumnya dikembalikan.'} ${[problems, name && needsObservation(data) && 'Lengkapi jumlah, tinggi dasar, dan arah awan.'].filter(Boolean).join(' ') || 'Periksa sebelum mengirim.'}`,
      undo: name ? undoData(res.sebelum, data) : null,
    });
  };

  const capture = async () => {
    const res = await askFrame('baca');
    if (!res?.ok) return setNotice({ tone: 'error', text: res?.pesan || 'BMKGSatu tidak menjawab.' });
    if (!PARTS.some((p) => partText(p.id, res.data[p.id]))) return setNotice({ tone: 'error', text: 'Cuaca, awan, dan keadaan tanah di formulir masih kosong.' });
    setNotice(null);
    return setDraft({ data: res.data });
  };

  const save = async (payload) => {
    await api.saveBmkgsatuTemplate(payload);
    setDraft(null);
    setNotice({ tone: 'success', text: `Template "${payload.name}" tersimpan.` });
    await load();
  };
  const remove = async (item) => {
    try {
      await api.deleteBmkgsatuTemplate(item.id);
      setNotice({ tone: 'success', text: `Template "${item.name}" dihapus.` });
    } catch (err) {
      setNotice({ tone: 'error', text: err.message });
    }
    await load();
  };

  const open = Boolean(link?.formulir);
  const words = query.toLowerCase().split(/[\s+]+/).filter(Boolean);
  const shared = (store?.items || []).filter((t) => t.shared);
  const mine = (store?.items || []).filter((t) => !t.shared);
  const shown = mine.filter((t) => words.every((w) => ` ${t.name} ${summarize(t.data)}`.toLowerCase().includes(` ${w}`)));
  const tone = { success: 'text-emerald-800', warning: 'text-amber-800', error: 'text-red-700' };
  const rows = (items) => (
    <ul>{items.map((item) => (
          <TemplateRow
            key={item.id} item={item} canFill={open && !busy} canEdit={!item.shared || isAdmin}
            onFill={(t) => fill(t.data, t.name)} onRename={(t) => setDraft({ id: t.id, name: t.name })} onDelete={remove}
          />
        ))}</ul>
  );
  const group = (title, items, empty) => (
    <section className="border-t border-line first:border-t-0">
      <h3 className="px-4 pb-1 pt-3 text-[13px] font-semibold text-slate-600">{title}</h3>
      {items.length ? (
        rows(items)
      ) : <p className="px-4 pb-3 text-[13px] text-slate-600">{empty}</p>}
    </section>
  );

  return (
    <>
      {link === null && <InstallGuide />}
      {link && store?.scriptVersion && link.versi !== store.scriptVersion && <InstallGuide update />}
      {link && !open && <p className="border-b border-line px-4 py-3 text-[13px] text-slate-700">Buka formulir <b>Sinoptik</b> di tab Meteorologi, lalu pilih stasiun, tanggal, dan jam.</p>}
      {store && !store.ready && <p className="border-b border-line px-4 py-3 text-[13px] text-amber-800">Template belum bisa disimpan: migration 042 belum dijalankan.</p>}
      {notice && (
        <div role="status" className="flex items-start gap-2 border-b border-line px-4 py-2.5 text-[13px]">
          <p className={`flex-1 ${tone[notice.tone]}`}>{notice.text}</p>
          {notice.undo && <button type="button" disabled={busy} onClick={() => fill(notice.undo)} className="inline-flex shrink-0 items-center gap-1 font-semibold text-accent underline"><Undo2 size={13} /> Urungkan</button>}
        </div>
      )}
      {draft ? (
        <SaveForm key={draft.id || 'baru'} draft={draft} isAdmin={isAdmin} onSave={save} onCancel={() => setDraft(null)} />
      ) : (
        <div className="border-b border-line px-4 py-3">
          <Button variant="secondary" size="sm" icon={Plus} className="w-full" disabled={!open || !store?.ready} onClick={capture}>Simpan isian jadi template</Button>
        </div>
      )}
      {!store && !notice && <p className="px-4 py-3 text-[13px] text-slate-600">Memuat template…</p>}
      {store?.ready && (
        <>
          {mine.length >= SEARCH_FROM && (
            <div className="border-b border-line px-4 py-3">
              <input type="search" aria-label="Cari template" placeholder="Cari template saya" value={query} onChange={(e) => setQuery(e.target.value)} className={fieldClass({ size: 'sm' })} />
            </div>
          )}
          {group('Template saya', shown, words.length ? 'Tidak ada yang cocok.' : 'Belum ada. Isi formulir Sinoptik, lalu simpan sebagai template.')}
          <section className="border-t border-line">
            <div className="flex items-center justify-between px-4 pb-1 pt-3">
              <h3 className="text-[13px] font-semibold text-slate-600">Template bersama</h3>
              {isAdmin && shared.length > 0 && (
                <button type="button" aria-pressed={managing} onClick={() => setManaging((v) => !v)} className="text-xs font-semibold text-accent underline">{managing ? 'Selesai' : 'Kelola'}</button>
              )}
            </div>
            {managing && shared.length > 0 ? rows(shared) : (
              <div className="divide-y divide-line px-4 pb-2">
                {groupByLevel(shared).map((g) => (
                  <div key={g.label} role="group" aria-label={`Template ${g.label}`} className="py-2.5">
                    <p className="mb-1.5 text-xs font-bold text-slate-600">{g.label}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {g.items.map((t) => (
                        <button
                          key={t.id} type="button" disabled={!open || busy} title={summarize(t.data)} onClick={() => fill(t.data, t.name)}
                          className="max-w-full truncate rounded-full border border-line bg-surface px-2.5 py-1 text-[13px] font-semibold text-ink hover:border-accent hover:bg-sunken disabled:opacity-50"
                        >{t.name}</button>
                      ))}
                    </div>
                  </div>
                ))}
                {!shared.length && <p className="pb-2 text-[13px] text-slate-600">Belum ada template dari admin.</p>}
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}
