import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api from '@/api/client';
import { Badge, Button, Field, FormCard, PANEL_CLASS, SessionBanner, fieldClass } from '@/components/form';
import KecamatanMap from '@/components/nowcasting-helper/KecamatanMap';
import ReviewList from '@/components/nowcasting-helper/ReviewList';
import { COLORS, buildShapes } from '@/components/nowcasting-helper/mapLayout';
import { useToast } from '@/context/ToastContext';
import { useFormSession } from '@/hooks/useFormSession';
import { IGNORED, STATUS, buildIndex, kabLabel, mergeDocuments, parseDocument, resolvedCode, splitDocuments } from '@/utils/nowcastingTextParser';

let geoCache = null;
function loadGeo() {
  if (!geoCache) {
    geoCache = Promise.all([api.getGeoLayer('ntt_kecamatan'), api.getGeoLayer('ntt_kabkota')])
      .then(([kec, kab]) => ({ index: buildIndex(kec.features), shapes: buildShapes(kec, kab) }))
      .catch((e) => { geoCache = null; throw e; });
  }
  return geoCache;
}

const labelOf = (meta, n) => (meta.dateLabel ? `${meta.isUpdate ? 'UPDATE ' : ''}${meta.dateLabel}${meta.issued ? ` ${meta.issued}` : ''}` : `Teks ${n}`);

/** Helper Nowcasting: teks peringatan dini (WhatsApp) → peta kecamatan NTT. Hanya alat bantu baca; tidak menyimpan ke server. */
export default function NowcastingHelperPage() {
  const { showToast } = useToast();
  const [geo, setGeo] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [text, setText] = useState('');
  const [docs, setDocs] = useState([]); // [{ id, raw, active, overrides }]
  const [openId, setOpenId] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const mapRef = useRef(null);
  const mapBoxRef = useRef(null);

  const load = useCallback(() => {
    loadGeo().then((g) => { setGeo(g); setLoadError(''); }).catch((e) => setLoadError(e.message || 'Data peta gagal dimuat'));
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);

  const session = useFormSession({
    formId: 'nowcasting-helper',
    enabled: true,
    snapshot: { text, docs },
    shouldRestore: (d) => Boolean(d?.text || d?.docs?.length),
    onRestore: (d) => { setText(d.text || ''); setDocs(Array.isArray(d.docs) ? d.docs : []); },
  });

  const parsedDocs = useMemo(() => {
    if (!geo) return [];
    return docs.map((d, i) => {
      const parsed = parseDocument(d.raw, geo.index);
      return { ...d, parsed, label: labelOf(parsed.meta, i + 1) };
    });
  }, [docs, geo]);
  const merged = useMemo(() => mergeDocuments(parsedDocs), [parsedDocs]);
  const activeDocs = parsedDocs.filter((d) => d.active);

  const rows = activeDocs.flatMap((doc) => doc.parsed.items.map((item) => {
    const code = resolvedCode(item, doc.overrides);
    const ignored = doc.overrides[item.id] === IGNORED;
    return { doc, item, code, ignored, pending: !code && !ignored };
  }));
  const review = rows.filter((r) => r.item.match !== 'exact' || r.item.kabFuzzy).sort((a, b) => Number(b.pending) - Number(a.pending));
  const count = {
    total: rows.length,
    exact: rows.filter((r) => r.item.match === 'exact').length,
    fuzzy: rows.filter((r) => r.item.match === 'fuzzy').length,
    none: rows.filter((r) => r.item.match === 'none').length,
    pending: rows.filter((r) => r.pending).length,
    warning: [...merged.values()].filter((m) => m.status === STATUS.WARNING).length,
  };
  const regions = geo
    ? geo.index.kabupaten
      .map((k) => ({ ...k, hit: k.kecamatan.filter((c) => merged.has(c.code)) }))
      .filter((k) => k.hit.length)
    : [];

  /** Menambah teks; mengembalikan true bila ada yang terbaca. */
  const addText = (raw) => {
    if (!geo) { showToast('Data peta masih dimuat, coba lagi sebentar.', 'info'); return false; }
    const known = new Set(docs.map((d) => d.raw));
    const parts = splitDocuments(raw).filter((p) => parseDocument(p, geo.index).items.length > 0);
    if (!parts.length) { showToast('Tidak ada daftar kecamatan yang terbaca. Pastikan ada baris seperti "Kabupaten Kupang: Semau, …".', 'error'); return false; }
    const fresh = parts.filter((p, i) => !known.has(p) && parts.indexOf(p) === i);
    if (!fresh.length) { showToast('Teks yang sama sudah ada di daftar.', 'info'); return true; }
    const base = docs.reduce((m, d) => Math.max(m, d.id), 0);
    setDocs([...docs, ...fresh.map((p, i) => ({ id: base + i + 1, raw: p, active: true, overrides: {} }))]);
    showToast(`${fresh.length} teks ditambahkan ke peta`, 'success');
    return true;
  };
  const onPaste = (e) => {
    if (text.trim() || !geo) return; // sedang mengedit: tempel seperti biasa
    const raw = e.clipboardData.getData('text');
    if (!raw.trim()) return;
    if (splitDocuments(raw).some((p) => parseDocument(p, geo.index).items.length)) {
      e.preventDefault();
      addText(raw);
    }
  };
  const patchDoc = (id, patch) => setDocs((list) => list.map((d) => (d.id === id ? { ...d, ...patch(d) } : d)));
  const reset = () => { setDocs([]); setText(''); setOpenId(null); session.clearSession(); };
  const focusOn = (code) => {
    mapRef.current?.focusOn(code);
    mapBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const sourceLabel = (id) => parsedDocs.find((d) => d.id === id)?.label || '';
  const validity = (m) => [m.start && `mulai ${m.start}`, m.end && `s/d ${m.end}`].filter(Boolean).join(' ') + (m.start || m.end ? ' WITA' : '');

  const exportLines = [
    ...activeDocs.slice(0, activeDocs.length > 3 ? 2 : 3).map((d) => [d.label, validity(d.parsed.meta)].filter(Boolean).join(' · ')),
    ...(activeDocs.length > 3 ? [`+ ${activeDocs.length - 2} teks lain`] : []),
    ...(count.pending ? [`Perhatian: ${count.pending} nama belum cocok dan tidak tampil di peta`] : []),
  ];

  return (
    <main className="w-full px-3 sm:px-4 mt-4 pb-6">
      <SessionBanner restoredAt={session.restoredAt} label={`${docs.length} teks`} onReset={reset} />
      <div className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)] items-start">
        <FormCard title="Tempel teks" icon="fas fa-paste" padding="p-4">
          <Field label="Teks peringatan dini" htmlFor="helper-text" hint="Tempel langsung dari WhatsApp. Boleh beberapa teks sekaligus.">
            <textarea
              id="helper-text"
              rows={5}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onPaste={onPaste}
              placeholder={'*Kabupaten Kupang:* Semau, Kupang Barat, …'}
              className={fieldClass({ className: 'resize-y' })}
            />
          </Field>
          <div className="flex gap-2 mt-3">
            <Button size="sm" icon="fas fa-plus" disabled={!text.trim() || !geo} onClick={() => { if (addText(text)) setText(''); }}>Tambahkan</Button>
            <Button size="sm" variant="ghost" icon="fas fa-eraser" disabled={!text && !docs.length} onClick={reset}>Kosongkan</Button>
          </div>

          {parsedDocs.length > 0 && (
            <div className="mt-4 space-y-2">
              <p className="font-display text-xs font-semibold text-slate-600">Teks masuk ({activeDocs.length} dari {parsedDocs.length} dipakai)</p>
              {parsedDocs.map((d) => {
                const m = d.parsed.meta;
                const w = d.parsed.items.filter((i) => i.status === STATUS.WARNING).length;
                return (
                  <div key={d.id} className={`${PANEL_CLASS} p-3 ${d.active ? '' : 'opacity-70'}`}>
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input type="checkbox" className="mt-1 accent-[#1A499A]" checked={d.active} onChange={() => patchDoc(d.id, (x) => ({ active: !x.active }))} />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-[#182168]">{d.label}</span>
                        <span className="block text-xs text-slate-600">{validity(m)}</span>
                        <span className="block text-xs text-slate-600">{w} peringatan · {d.parsed.items.length - w} meluas</span>
                      </span>
                    </label>
                    <div className="flex flex-wrap items-center gap-1 mt-1">
                      {m.endAt != null && m.endAt < now && <Badge tone="orange">Masa berlaku lewat</Badge>}
                      <Button size="sm" variant="ghost" onClick={() => setOpenId(openId === d.id ? null : d.id)}>{openId === d.id ? 'Tutup teks' : 'Lihat teks'}</Button>
                      <Button size="sm" variant="ghost" onClick={() => setDocs(docs.filter((x) => x.id !== d.id))}>Hapus</Button>
                    </div>
                    {openId === d.id && <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap break-words text-xs text-slate-700 font-sans">{d.raw}</pre>}
                  </div>
                );
              })}
              <p className="text-xs text-slate-500">Teks yang dicentang digabung. Bila satu kecamatan muncul di dua status, peringatan yang dipakai.</p>
            </div>
          )}
        </FormCard>

        <div ref={mapBoxRef} className="scroll-mt-4 min-w-0">
          <FormCard
            title="Peta kecamatan"
            icon="fas fa-map"
            padding="p-3"
            actions={merged.size > 0 && (
              <>
                <Badge tone="orange">{count.warning} peringatan</Badge>
                <Badge tone="warning">{merged.size - count.warning} meluas</Badge>
                {count.pending > 0 && <Badge tone="danger">{count.pending} belum cocok</Badge>}
              </>
            )}
          >
            {geo && <KecamatanMap ref={mapRef} shapes={geo.shapes} merged={merged} sourceLabel={sourceLabel} exportLines={exportLines} onError={(m) => showToast(m, 'error')} />}
            {!geo && !loadError && <p className="py-24 text-center text-sm text-slate-600"><i className="fas fa-spinner fa-spin mr-2" />Memuat batas kecamatan…</p>}
            {loadError && (
              <div className="py-20 text-center text-sm text-[#DD101A]">
                <p className="mb-3">{loadError}</p>
                <Button size="sm" variant="secondary" icon="fas fa-rotate" onClick={load}>Coba lagi</Button>
              </div>
            )}
          </FormCard>
        </div>
      </div>

      {rows.length > 0 && (
        <div className="grid gap-4 mt-4 lg:grid-cols-2 items-start">
          <FormCard
            title="Perlu dicek"
            icon="fas fa-spell-check"
            tone={count.pending ? 'danger' : review.length ? 'warning' : 'success'}
            subtitle={`${count.total} nama di teks = ${count.exact} cocok + ${count.fuzzy} beda ejaan + ${count.none} tidak cocok`}
          >
            {review.length ? (
              <ReviewList
                rows={review}
                index={geo.index}
                onFocus={focusOn}
                onResolve={(docId, itemId, value) => patchDoc(docId, (d) => ({ overrides: { ...d.overrides, [itemId]: value } }))}
              />
            ) : <p className="text-sm text-slate-600">Semua nama cocok dengan data kecamatan BPS.</p>}
          </FormCard>
          <FormCard title="Daftar wilayah" icon="fas fa-list" subtitle="Klik nama untuk menyorotnya di peta">
            <div className="space-y-3">
              {regions.map((k) => (
                <div key={k.name}>
                  <p className="font-display text-xs font-semibold text-slate-600 mb-1.5">{kabLabel(k.name)} ({k.hit.length} dari {k.kecamatan.length})</p>
                  <div className="flex flex-wrap gap-1.5">
                    {k.hit.map((c) => (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => focusOn(c.code)}
                        className="px-2.5 py-1 rounded-full border border-slate-400 text-xs font-semibold text-[#182168] hover:ring-2 hover:ring-[#1A499A]/40"
                        style={{ background: COLORS[merged.get(c.code).status] }}
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </FormCard>
        </div>
      )}
    </main>
  );
}
