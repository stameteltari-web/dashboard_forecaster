import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Check, Code2, History, Maximize, Monitor, Redo2, Ruler, Save, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import api from '@/api/client';
import { Badge, Button, SegmentedTabs } from '@/components/form';
import { ConfirmModal } from '@/components/Modals';
import { useToast } from '@/context/ToastContext';
import InfographicEjsEditor from '@/components/admin/InfographicEjsEditor';
import ElementPanel from '@/components/admin/visual-editor/ElementPanel';
import ImageLibraryModal from '@/components/admin/visual-editor/ImageLibraryModal';
import LayerPanel from '@/components/admin/visual-editor/LayerPanel';
import StylePanel from '@/components/admin/visual-editor/StylePanel';
import VersionDrawer from '@/components/admin/visual-editor/VersionDrawer';
import VisualCanvas from '@/components/admin/visual-editor/VisualCanvas';
import { CANVAS_H, CANVAS_W, imageElement } from '@/components/admin/visual-editor/constants';
import { colorsIn, contrastRatio } from '@/components/admin/visual-editor/color';
import { checkGuidelines } from '@/components/admin/visual-editor/guidelineCheck';
import { describe, instances, isLocked, movePatch, primary, rectOf, resizePatch } from '@/components/admin/visual-editor/visualDom';
import { readItems } from '@/components/admin/visual-editor/itemContent';
import useSourceHistory from '@/hooks/useSourceHistory';
import {
  addElement, annotate, clearStyles, duplicateElement, getTextParts, isOwnElement, parseTags, readVisualStyles, removeElement, setStyles, setSwap, setTextPart, skeleton,
} from '@/utils/ejsVisualSource';
import { buildDataFields } from '@/utils/infographicDataFields';

const CSS_PROPS = [
  'display', 'position', 'z-index', 'rotate', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-align', 'font-style', 'text-decoration-line',
  'text-transform', 'text-shadow', 'color', 'background-color', 'object-fit', 'border-top-width', 'border-top-style', 'border-top-color', 'border-radius', 'box-shadow', 'opacity', 'gap',
  'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
];
const DATASETS = [['contoh', 'Data contoh'], ['ekstrem', 'Teks panjang'], ['kosong', 'Data kosong']];
const EMPTY_RENDER = { html: '', skeleton: null, computed: {}, empty: false };
const draftKey = (id) => `infographicVisual:draft:${id}`;

const readDraft = (id) => { try { return JSON.parse(sessionStorage.getItem(draftKey(id)) || 'null'); } catch { return null; } };
const writeDraft = (id, draft) => { try { if (draft) sessionStorage.setItem(draftKey(id), JSON.stringify(draft)); else sessionStorage.removeItem(draftKey(id)); } catch { /* penyimpanan penuh: draf dilewati */ } };

/** Warna awal teks/ikon baru: putih bila latar slide gelap. */
const readableColor = (doc, color) => {
  const bg = [doc?.querySelector('.background'), doc?.body, doc?.documentElement].filter(Boolean).flatMap((el) => {
    const cs = doc.defaultView.getComputedStyle(el);
    return [...colorsIn(cs.backgroundImage), ...colorsIn(cs.backgroundColor)];
  }).find((c) => c.alpha >= 0.95);
  return bg && contrastRatio(color, bg.hex) < 3 ? '#FFFFFF' : color;
};

/** Tag berisi data EJS langsung di dalamnya. */
const hasDirectData = (source, tag) => tag.closeStart > tag.openEnd && /<%[=-]/.test(source.slice(tag.openEnd, tag.closeStart));

/** Editor visual slide infografis (layar penuh). Menulis ke kode EJS yang sama dengan editor kode. */
export default function AdminInfographicVisual() {
  const { slideId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { value: source, commit, reset, undo, redo, canUndo, canRedo } = useSourceHistory();

  const canvasRef = useRef(null);
  const textRef = useRef(null);
  const dragItemRef = useRef(null);
  const requestRef = useRef(0);

  const [slide, setSlide] = useState(null);
  const [form, setForm] = useState(null);
  const [testData, setTestData] = useState({});
  const [versionsReady, setVersionsReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [draftOffer, setDraftOffer] = useState(null);

  const [name, setName] = useState('');
  const [isActive, setIsActive] = useState(false);
  const [mode, setMode] = useState('visual');
  const [dataset, setDataset] = useState('contoh');
  const [theme, setTheme] = useState('biru');
  const [zoom, setZoom] = useState('fit');
  const [showGuides, setShowGuides] = useState(true);
  const [leftTab, setLeftTab] = useState('layer');

  const [rendered, setRendered] = useState(EMPTY_RENDER);
  const [renderError, setRenderError] = useState(null);
  const [selection, setSelection] = useState([]);
  const [unlocked, setUnlocked] = useState({}); // { nomorTag: true (dibuka) | false (dikunci) }
  const [snapshot, setSnapshot] = useState({ nodes: [], notes: [], info: null });
  const [images, setImages] = useState([]);
  const [imagePick, setImagePick] = useState(null); // { onPick }
  const [showVersions, setShowVersions] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [dummyChanged, setDummyChanged] = useState(false);

  const tags = useMemo(() => parseTags(source), [source]);
  const isDirty = Boolean(slide) && (source !== slide.ejs_content || name !== slide.slide_name || isActive !== Boolean(slide.is_active) || dummyChanged);

  const openSlide = useCallback((data) => {
    setSlide(data);
    setName(data.slide_name);
    setIsActive(Boolean(data.is_active));
    setSelection([]);
    setUnlocked({});
    setDummyChanged(false);
    reset(data.ejs_content || '');
  }, [reset]);

  useEffect(() => {
    let alive = true;
    api.getInfographicSlide(slideId)
      .then((res) => {
        if (!alive) return;
        setForm(res.form);
        setTestData(res.testData || {});
        setVersionsReady(Boolean(res.versionsReady));
        openSlide(res.data);
        const draft = readDraft(slideId);
        if (draft && draft.rev === res.data.content_rev && draft.source !== res.data.ejs_content) setDraftOffer(draft);
      })
      .catch((err) => { if (alive) setLoadError(err.message || 'Slide gagal dimuat'); });
    api.getInfographicImages().then((res) => { if (alive) setImages(res.data || []); }).catch(() => {});
    return () => { alive = false; };
  }, [slideId, openSlide]);

  // Draf sementara di tab ini, agar refresh tidak menghilangkan pekerjaan.
  useEffect(() => {
    if (!slide || draftOffer) return undefined;
    const timer = setTimeout(() => writeDraft(slideId, source !== slide.ejs_content ? { rev: slide.content_rev, source, name } : null), 500);
    return () => clearTimeout(timer);
  }, [slide, slideId, source, name, draftOffer]);

  useEffect(() => {
    if (!isDirty) return undefined;
    const warn = (e) => { e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  // Render di server hanya bila kerangka, data, atau mode warna berubah; editan gaya cukup ditambal di kanvas.
  const dummyData = useMemo(() => {
    if (dataset !== 'contoh') return testData[dataset] || {};
    const own = slide?.dummy_data_json;
    return own && Object.keys(own).length ? own : form?.sampleData || {};
  }, [dataset, testData, slide, form]);
  const currentSkeleton = useMemo(() => skeleton(source), [source]);
  const sourceRef = useRef(source);
  useEffect(() => { sourceRef.current = source; }, [source]);
  useEffect(() => {
    if (!slide || mode !== 'visual') return undefined;
    const id = requestRef.current + 1;
    requestRef.current = id;
    const timer = setTimeout(async () => {
      try {
        const res = await api.previewInfographicEjs({ ejsContent: annotate(sourceRef.current), dummyData, formId: slide.form_id, theme });
        if (requestRef.current !== id) return;
        if (res.ok) {
          setRendered({ html: res.html, skeleton: currentSkeleton, computed: res.computed || {}, empty: Boolean(res.empty) });
          setRenderError(null);
        } else setRenderError(res.error || { message: 'Slide gagal dirender.' });
      } catch (err) {
        if (requestRef.current === id) setRenderError({ message: err.message });
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [slide, mode, dummyData, theme, currentSkeleton]);

  /** Baca ulang kanvas: daftar layer, info elemen terpilih, dan catatan panduan. */
  const readCanvas = useCallback((doc) => {
    if (!doc?.body) return;
    const { rules } = readVisualStyles(source);
    const nodes = [];
    const byIndex = new Map();
    for (const tag of tags) {
      const list = instances(doc, tag.index);
      if (!list.length) continue;
      const isLayer = /(^|\s)visual-layer(\s|$)/.test(tag.cls);
      const node = {
        index: tag.index,
        name: describe(tag, list[0]),
        count: list.length,
        hidden: rules[tag.ve]?.display === 'none',
        locked: isLocked(tags, tag.index, unlocked),
        hasData: hasDirectData(source, tag),
        children: [],
      };
      const parent = tag.parent === null ? null : byIndex.get(tag.parent);
      const target = parent ? parent.children : nodes;
      if (isLayer) node.children = nodes; else target.push(node);
      byIndex.set(tag.index, node);
    }
    const index = selection[0];
    const tag = tags[index];
    const el = tag ? primary(doc, index) : null;
    let info = null;
    if (el) {
      const cs = doc.defaultView.getComputedStyle(el);
      info = {
        index,
        tag,
        rect: rectOf(el),
        css: Object.fromEntries(CSS_PROPS.map((p) => [p, cs.getPropertyValue(p)])),
        rule: rules[tag.ve] || {},
        count: instances(doc, index).length,
        own: isOwnElement(tags, index),
        parts: getTextParts(source, index, tags),
        items: readItems(doc, source, tags, index),
        name: describe(tag, el),
        formula: /\sstyle="[^"]*<%/.test(source.slice(tag.start, tag.openEnd)),
      };
    }
    setSnapshot({ nodes, notes: checkGuidelines(doc, source, tags), info });
  }, [source, tags, selection, unlocked]);

  const doc = () => canvasRef.current?.getDoc();
  const patchStyles = useCallback((patches, key) => commit(setStyles(source, patches), key), [commit, source]);
  const styleSelected = (styles) => patchStyles(selection.map((index) => ({ index, styles })), `gaya:${selection.join()}:${Object.keys(styles).join()}`);

  const setRect = (change) => {
    const el = primary(doc(), selection[0]);
    if (!el) return;
    const now = rectOf(el);
    const target = { x: change.x ?? now.x, y: change.y ?? now.y };
    if (change.w === undefined && change.h === undefined) {
      patchStyles([{ index: selection[0], styles: movePatch(el, target.x - now.x, target.y - now.y) }], 'posisi');
      return;
    }
    patchStyles([{ index: selection[0], styles: resizePatch(doc(), selection[0], { ...target, w: change.w, h: change.h }) }], 'ukuran');
  };

  const align = (side) => {
    const items = selection.map((index) => ({ index, el: primary(doc(), index) })).filter((i) => i.el).map((i) => ({ ...i, r: rectOf(i.el) }));
    if (!items.length) return;
    const area = items.length === 1 ? { x: 0, y: 0, r: CANVAS_W, b: CANVAS_H } : {
      x: Math.min(...items.map((i) => i.r.x)), y: Math.min(...items.map((i) => i.r.y)), r: Math.max(...items.map((i) => i.r.x + i.r.w)), b: Math.max(...items.map((i) => i.r.y + i.r.h)),
    };
    const delta = ({ r }) => ({
      left: [area.x - r.x, 0], center: [(area.x + area.r) / 2 - (r.x + r.w / 2), 0], right: [area.r - (r.x + r.w), 0],
      top: [0, area.y - r.y], middle: [0, (area.y + area.b) / 2 - (r.y + r.h / 2)], bottom: [0, area.b - (r.y + r.h)],
    }[side]);
    patchStyles(items.map((i) => ({ index: i.index, styles: movePatch(i.el, ...delta(i)) })));
  };

  const insertElement = useCallback((item, point) => {
    const at = point || { x: CANVAS_W / 2, y: CANVAS_H / 2 };
    const [w, h] = item.size;
    const result = addElement(source, item.html, { ...item.styles, ...(item.styles.color ? { color: readableColor(canvasRef.current?.getDoc(), item.styles.color) } : {}), translate: `${Math.round(at.x - w / 2)}px ${Math.round(at.y - h / 2)}px` });
    commit(result.source);
    setSelection([result.index]);
  }, [source, commit]);

  const pickImage = (onPick) => setImagePick({ onPick });
  const addImage = () => pickImage((file) => insertElement(imageElement(`visual-asset:${file}`)));

  const removeSelected = useCallback(() => {
    let next = source;
    // Elemen buatan editor dihapus dari nomor terbesar agar nomor lain tidak bergeser; elemen bawaan disembunyikan.
    for (const index of [...selection].sort((a, b) => b - a)) {
      next = isOwnElement(parseTags(next), index) ? removeElement(next, index) : setStyles(next, [{ index, styles: { display: 'none' } }]);
    }
    commit(next);
    setSelection([]);
  }, [source, selection, commit]);

  const duplicateSelected = useCallback(() => {
    if (!isOwnElement(tags, selection[0])) {
      showToast('Hanya elemen yang ditambahkan dari editor ini yang bisa diduplikat', 'info');
      return;
    }
    const el = primary(canvasRef.current?.getDoc(), selection[0]);
    const result = duplicateElement(source, selection[0], el ? movePatch(el, 24, 24) : {});
    commit(result.source);
    setSelection([result.index]);
  }, [source, tags, selection, commit, showToast]);

  const save = useCallback(async () => {
    if (!slide || isSaving) return;
    if (!name.trim()) { showToast('Nama slide tidak boleh kosong', 'error'); return; }
    if (renderError) { showToast('Slide masih galat. Perbaiki atau batalkan perubahan sebelum menyimpan.', 'error'); return; }
    setIsSaving(true);
    try {
      const { data } = await api.updateInfographicSlide(slide.id, {
        slide_name: name.trim(), ejs_content: source, is_active: isActive, dummy_data_json: slide.dummy_data_json || {}, base_rev: slide.content_rev, source: 'visual',
      });
      setSlide(data);
      setName(data.slide_name);
      setDummyChanged(false);
      writeDraft(slideId, null);
      showToast('Slide disimpan', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan slide', 'error');
    } finally {
      setIsSaving(false);
    }
  }, [slide, slideId, name, source, isActive, isSaving, renderError, showToast]);

  const handleUndo = useCallback(() => { undo(); setSelection([]); }, [undo]);
  const handleRedo = useCallback(() => { redo(); setSelection([]); }, [redo]);

  useEffect(() => {
    if (mode !== 'visual') return undefined;
    const onKey = (e) => {
      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (ctrl && key === 's') { e.preventDefault(); if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); setTimeout(() => saveRef.current(), 0); return; }
      if (e.target.closest?.('input, textarea, select, [role="dialog"]')) return;
      if (ctrl && key === 'z') { e.preventDefault(); if (e.shiftKey) handleRedo(); else handleUndo(); return; }
      if (ctrl && key === 'y') { e.preventDefault(); handleRedo(); return; }
      if (!selection.length) return;
      if (ctrl && key === 'd') { e.preventDefault(); duplicateSelected(); return; }
      if (key === 'delete' || key === 'backspace') { e.preventDefault(); removeSelected(); return; }
      if (key === 'escape') {
        const parent = tags[selection[0]]?.parent ?? null;
        setSelection(parent === null || /(^|\s)visual-layer(\s|$)/.test(tags[parent].cls) ? [] : [parent]);
        return;
      }
      const step = e.shiftKey ? 10 : 1;
      const move = { arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, -step], arrowdown: [0, step] }[key];
      if (!move) return;
      e.preventDefault();
      const d = canvasRef.current?.getDoc();
      const patches = selection.map((index) => ({ index, el: primary(d, index) })).filter((i) => i.el).map((i) => ({ index: i.index, styles: movePatch(i.el, ...move) }));
      patchStyles(patches, 'panah');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, selection, tags, handleUndo, handleRedo, duplicateSelected, removeSelected, patchStyles]);
  const saveRef = useRef(save);
  useEffect(() => { saveRef.current = save; }, [save]);

  const leave = () => navigate(`/admin/infographics?form=${encodeURIComponent(slide?.form_id || '')}${slide?.group_id ? `&group=${slide.group_id}` : ''}&slide=${slideId}`);
  const dataFields = useMemo(() => buildDataFields(form?.fields, { data: dummyData, computed: rendered.computed }), [form, dummyData, rendered.computed]);
  const supportsTheme = /<html[^>]*\bdata-theme-aware\b/i.test(source);

  if (loadError) {
    return (
      <div className="fixed inset-0 z-[60] bg-[#F5F7FA] flex flex-col items-center justify-center gap-4 text-center p-6">
        <p className="text-sm text-[#DD101A]" role="alert">{loadError}</p>
        <Button variant="secondary" icon={ArrowLeft} onClick={() => navigate('/admin/infographics')}>Kembali ke daftar infografis</Button>
      </div>
    );
  }
  if (!slide) return <div className="fixed inset-0 z-[60] bg-[#F5F7FA] flex items-center justify-center text-sm text-slate-600">Memuat slide…</div>;

  if (mode === 'kode') {
    return (
      <InfographicEjsEditor
        slide={{ ...slide, slide_name: name, is_active: isActive, ejs_content: source }}
        savedSlide={slide}
        form={form}
        onClose={() => { if (isDirty) setMode('visual'); else leave(); }}
        onOpenVisual={(next) => {
          commit(next.ejsContent);
          setName(next.slideName);
          setIsActive(next.isActive);
          if (JSON.stringify(next.dummyData) !== JSON.stringify(slide.dummy_data_json)) {
            setSlide({ ...slide, dummy_data_json: next.dummyData });
            setDummyChanged(true);
          }
          setSelection([]);
          setMode('visual');
        }}
        onSaved={(data) => { setSlide(data); setDummyChanged(false); commit(data.ejs_content); setName(data.slide_name); setIsActive(Boolean(data.is_active)); writeDraft(slideId, null); }}
      />
    );
  }

  const { nodes, notes, info } = snapshot;
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-[#F5F7FA] text-[#182168]">
      <div className="lg:hidden absolute inset-0 z-10 bg-[#F5F7FA] flex flex-col items-center justify-center gap-3 text-center p-6">
        <Monitor size={36} className="text-[#1A499A]" />
        <p className="text-sm text-slate-700">Editor visual butuh layar lebar. Buka halaman ini di laptop atau PC.</p>
        <Button variant="secondary" icon={ArrowLeft} onClick={leave}>Kembali</Button>
      </div>

      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 bg-white border-b border-[#E6E7E8]">
        <Button size="sm" variant="ghost" icon={ArrowLeft} onClick={() => (isDirty ? setConfirmLeave(true) : leave())}>Kembali</Button>
        <span className="hidden xl:inline text-xs font-semibold text-slate-600">{form?.label || slide.form_id} /</span>
        <input type="text" aria-label="Nama slide" value={name} onChange={(e) => setName(e.target.value)} className="w-52 rounded-lg border border-[#E6E7E8] px-2.5 py-1.5 text-sm font-semibold focus:outline-none focus:border-[#1A499A]" />
        <Button size="sm" variant="secondary" icon={Code2} onClick={() => setMode('kode')}>Kode EJS</Button>
        <div className="flex">
          <button type="button" onClick={handleUndo} disabled={!canUndo} title="Urungkan (Ctrl+Z)" aria-label="Urungkan" className="p-2 rounded-lg hover:bg-slate-100 disabled:opacity-30"><Undo2 size={16} /></button>
          <button type="button" onClick={handleRedo} disabled={!canRedo} title="Ulangi (Ctrl+Y)" aria-label="Ulangi" className="p-2 rounded-lg hover:bg-slate-100 disabled:opacity-30"><Redo2 size={16} /></button>
        </div>
        <div className="flex items-center">
          <button type="button" onClick={() => setZoom(Math.max(0.2, Number(((canvasRef.current?.getScale() || 0.5) - 0.1).toFixed(2))))} title="Perkecil" aria-label="Perkecil" className="p-2 rounded-lg hover:bg-slate-100"><ZoomOut size={16} /></button>
          <button type="button" onClick={() => setZoom('fit')} title="Paskan ke layar" aria-label="Paskan ke layar" aria-pressed={zoom === 'fit'} className={`p-2 rounded-lg hover:bg-slate-100 ${zoom === 'fit' ? 'text-[#1A499A]' : 'text-slate-600'}`}><Maximize size={16} /></button>
          <button type="button" onClick={() => setZoom(Math.min(2, Number(((canvasRef.current?.getScale() || 0.5) + 0.1).toFixed(2))))} title="Perbesar" aria-label="Perbesar" className="p-2 rounded-lg hover:bg-slate-100"><ZoomIn size={16} /></button>
          <button type="button" onClick={() => setShowGuides(!showGuides)} title="Zona logo dan footer" aria-label="Zona logo dan footer" aria-pressed={showGuides} className={`p-2 rounded-lg hover:bg-slate-100 ${showGuides ? 'text-[#1A499A]' : 'text-slate-400'}`}><Ruler size={16} /></button>
        </div>
        <div className="flex items-center gap-3 ml-auto">
          <select aria-label="Data uji" title="Data uji untuk preview" value={dataset} onChange={(e) => setDataset(e.target.value)} className="rounded-lg border border-[#E6E7E8] bg-white px-2 py-1.5 text-xs font-semibold focus:outline-none focus:border-[#1A499A]">
            {DATASETS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
          {supportsTheme && <SegmentedTabs size="sm" items={[{ id: 'biru', label: 'Biru' }, { id: 'putih', label: 'Putih' }]} value={theme} onChange={setTheme} />}
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600"><input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="accent-[#1A499A]" />Aktif</label>
          <Button size="sm" variant="ghost" icon={History} disabled={!versionsReady} title={versionsReady ? 'Riwayat versi' : 'Riwayat versi butuh migration 036 (npm run db:migrate)'} onClick={() => setShowVersions(true)}>Riwayat</Button>
          {isDirty && <Badge tone="warning">Belum disimpan</Badge>}
          <Button size="sm" variant="success" icon={Save} loading={isSaving} disabled={!isDirty} onClick={save}>Simpan</Button>
        </div>
      </header>

      {draftOffer && (
        <div className="flex items-center gap-3 px-4 py-2 bg-[#4D99D3]/15 text-sm">
          <span className="flex-1">Ada perubahan yang belum disimpan dari sesi sebelumnya.</span>
          <Button size="sm" onClick={() => { commit(draftOffer.source); setName(draftOffer.name || name); setDraftOffer(null); }}>Lanjutkan</Button>
          <Button size="sm" variant="ghost" onClick={() => { writeDraft(slideId, null); setDraftOffer(null); }}>Buang</Button>
        </div>
      )}
      {renderError && (
        <div role="alert" className="flex items-start gap-3 px-4 py-2 bg-[#DD101A]/10 text-[#DD101A] text-sm">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <pre className="flex-1 whitespace-pre-wrap font-mono text-xs max-h-24 overflow-auto">{renderError.message}</pre>
          <Button size="sm" variant="secondary" onClick={() => setMode('kode')}>Buka Kode EJS</Button>
        </div>
      )}

      <div className="flex-1 min-h-0 flex">
        <aside className="w-64 shrink-0 bg-white border-r border-[#E6E7E8] flex flex-col min-h-0">
          <div className="p-2 border-b border-[#E6E7E8]"><SegmentedTabs size="sm" fullWidth items={[{ id: 'layer', label: 'Layer' }, { id: 'elemen', label: 'Elemen' }]} value={leftTab} onChange={setLeftTab} /></div>
          <div className="flex-1 overflow-y-auto">
            {leftTab === 'layer' ? (
              <LayerPanel
                nodes={nodes}
                selection={selection}
                onSelect={(index, add) => setSelection(add && !selection.includes(index) ? [...selection, index] : [index])}
                onToggleHidden={(index, hide) => patchStyles([{ index, styles: { display: hide ? 'none' : null } }])}
                onToggleLock={(index, lock) => { setUnlocked({ ...unlocked, [index]: !lock }); if (lock) setSelection(selection.filter((i) => i !== index)); }}
              />
            ) : (
              <ElementPanel dataFields={dataFields} onAdd={(item) => insertElement(item)} onDragItem={(item) => { dragItemRef.current = item; }} onPickImage={addImage} />
            )}
          </div>
        </aside>

        <VisualCanvas
          ref={canvasRef}
          rendered={rendered}
          source={source}
          tags={tags}
          selection={selection}
          unlocked={unlocked}
          zoom={zoom}
          showGuides={showGuides}
          onZoom={setZoom}
          onSelect={setSelection}
          onPatch={(patches) => patchStyles(patches)}
          onDeepText={() => { textRef.current?.focus(); textRef.current?.select(); }}
          onSynced={readCanvas}
          onDropElement={(point) => { if (dragItemRef.current) insertElement(dragItemRef.current, point); dragItemRef.current = null; }}
        />

        <aside className="w-80 shrink-0 bg-white border-l border-[#E6E7E8] overflow-y-auto" aria-label="Panel gaya">
          <StylePanel
            key={selection[0] ?? 'kosong'}
            info={info && selection.includes(info.index) ? info : null}
            multiCount={selection.length}
            images={images}
            textRef={textRef}
            onStyle={styleSelected}
            onRect={setRect}
            onAlign={align}
            onText={(part, text) => commit(setTextPart(source, selection[0], part, text), `teks:${selection[0]}:${part}`)}
            onClear={() => commit(selection.reduce((s, index) => clearStyles(s, index), source))}
            onDuplicate={duplicateSelected}
            onDelete={removeSelected}
            onPickImage={pickImage}
            onSwap={(item, isi) => commit(setSwap(source, item, isi), `isi:${item.key}`)}
          />
        </aside>
      </div>

      <footer className="border-t border-[#E6E7E8] bg-white text-xs">
        <button type="button" onClick={() => setShowNotes(!showNotes)} disabled={!notes.length} aria-expanded={showNotes && notes.length > 0} className="w-full flex items-center gap-2 px-4 py-2 text-left font-semibold">
          {notes.length ? <AlertTriangle size={14} className="text-[#F36821]" /> : <Check size={14} className="text-[#3f7a2c]" />}
          <span className="truncate">{rendered.empty ? 'Slide ini kosong untuk data yang dipilih; di dashboard otomatis dilewati.' : notes.length ? `${notes.length} catatan panduan BMKG: ${notes[0].text}` : 'Sesuai panduan BMKG'}</span>
        </button>
        {showNotes && notes.length > 0 && (
          <ul className="max-h-40 overflow-y-auto px-4 pb-3 space-y-1">
            {notes.map((n) => <li key={n.text}><button type="button" onClick={() => setSelection([n.index])} className="text-left text-slate-700 hover:text-[#1A499A] hover:underline">{n.text}</button></li>)}
          </ul>
        )}
      </footer>

      {imagePick && <ImageLibraryModal images={images} onChange={setImages} onClose={() => setImagePick(null)} onPick={(file) => { imagePick.onPick(file); setImagePick(null); }} />}
      {showVersions && (
        <VersionDrawer
          slideId={slide.id}
          formId={slide.form_id}
          theme={theme}
          isDirty={isDirty}
          onClose={() => setShowVersions(false)}
          onRestored={(data, versionNo) => { openSlide(data); writeDraft(slideId, null); setShowVersions(false); showToast(`Versi ${versionNo} dipulihkan`, 'success'); }}
        />
      )}
      <ConfirmModal
        isOpen={confirmLeave}
        title="Tinggalkan editor?"
        message="Perubahan yang belum disimpan akan hilang."
        confirmText="Tinggalkan"
        type="danger"
        onConfirm={() => { writeDraft(slideId, null); setConfirmLeave(false); leave(); }}
        onCancel={() => setConfirmLeave(false)}
      />
    </div>
  );
}
