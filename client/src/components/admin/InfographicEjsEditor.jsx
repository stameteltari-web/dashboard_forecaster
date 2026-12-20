import React, { useState, useEffect, useRef, useCallback } from 'react';
import CodeMirror, { EditorView } from '@uiw/react-codemirror';
import { html } from '@codemirror/lang-html';
import { json } from '@codemirror/lang-json';
import { oneDark } from '@codemirror/theme-one-dark';
import {
  ArrowLeft,
  Save,
  Copy,
  Check,
  PlusCircle,
  AlertTriangle,
  RefreshCw,
  Code2,
  Eye,
  Braces,
  RotateCcw,
  Search,
  ZoomIn,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  WrapText,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';

const ZOOM_OPTIONS = [
  { value: 'fit', label: 'Auto Fit' },
  { value: '0.25', label: '25%' },
  { value: '0.35', label: '35%' },
  { value: '0.5', label: '50%' },
  { value: '0.75', label: '75%' },
  { value: '1', label: '100%' },
];

// Tata letak editor (panel Variabel/Preview, word wrap, layar penuh) diingat per browser.
const LAYOUT_KEY = 'infographicEditor:layout:v1';
const DEFAULT_LAYOUT = { showVars: true, showPreview: true, wrap: true, fullscreen: true };
function readLayout() {
  try {
    return { ...DEFAULT_LAYOUT, ...(JSON.parse(localStorage.getItem(LAYOUT_KEY) || '{}') || {}) };
  } catch {
    return DEFAULT_LAYOUT;
  }
}

/** Panel yang diciutkan: rel tipis berlabel vertikal; klik untuk membuka lagi. */
function CollapsedRail({ label, icon, onOpen, side }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      title={`Tampilkan ${label}`}
      className={`hidden lg:flex w-9 shrink-0 flex-col items-center gap-3 py-3 bg-slate-50 hover:bg-blue-50 text-slate-500 hover:text-blue-700 transition-colors ${
        side === 'left' ? 'border-r' : 'border-l'
      } border-slate-200`}
    >
      {icon}
      <span className="text-[11px] font-black uppercase tracking-wider [writing-mode:vertical-rl] rotate-180">{label}</span>
    </button>
  );
}

export default function InfographicEjsEditor({ slide, form, onClose, onSaved }) {
  const { showToast } = useToast();
  const editorViewRef = useRef(null);
  const previewContainerRef = useRef(null);

  const [slideName, setSlideName] = useState(slide.slide_name || '');
  const [isActive, setIsActive] = useState(Boolean(slide.is_active));
  const [ejsContent, setEjsContent] = useState(slide.ejs_content || '');
  const [dummyJsonText, setDummyJsonText] = useState(() =>
    JSON.stringify(slide.dummy_data_json || form?.sampleData || {}, null, 2)
  );

  const [rightTab, setRightTab] = useState('preview'); // 'preview' | 'json'
  const [zoomMode, setZoomMode] = useState('fit');
  const [fitScale, setFitScale] = useState(0.42);
  const [fieldSearch, setFieldSearch] = useState('');
  const [fieldGroup, setFieldGroup] = useState('all'); // 'all' | 'input' | 'computed' | 'asset'
  const [copiedKey, setCopiedKey] = useState(null);

  const [previewHtml, setPreviewHtml] = useState('');
  const [previewError, setPreviewError] = useState(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [layout, setLayout] = useState(readLayout);
  const toggleLayout = (key) => setLayout((prev) => {
    const next = { ...prev, [key]: !prev[key] };
    try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(next)); } catch { /* abaikan */ }
    return next;
  });
  const codeExtensions = layout.wrap ? [html(), EditorView.lineWrapping] : [html()];
  const jsonExtensions = layout.wrap ? [json(), EditorView.lineWrapping] : [json()];

  // Measure preview container to compute Auto Fit scale for 1080x1350px
  useEffect(() => {
    const el = previewContainerRef.current;
    if (!el) return undefined;

    const updateScale = () => {
      const rect = el.getBoundingClientRect();
      const padW = 32;
      const padH = 32;
      const availW = Math.max(200, rect.width - padW);
      const availH = Math.max(200, rect.height - padH);
      const scale = Math.min(availW / 1080, availH / 1350, 1);
      setFitScale(Number(scale.toFixed(3)));
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(el);
    return () => observer.disconnect();
  }, [rightTab, layout.showPreview, layout.fullscreen]);

  const activeScale = zoomMode === 'fit' ? fitScale : Number(zoomMode);

  const runPreview = useCallback(async (code, jsonStr) => {
    setIsPreviewing(true);
    try {
      const res = await api.previewInfographicEjs({
        ejsContent: code,
        dummyData: jsonStr,
        formId: form?.id || slide.form_id,
      });
      if (res.ok) {
        setPreviewHtml(res.html || '');
        setPreviewError(null);
      } else {
        setPreviewError(res.error || { message: 'Gagal merender preview EJS.' });
      }
    } catch (err) {
      setPreviewError({ type: 'NETWORK_ERROR', message: err.message });
    } finally {
      setIsPreviewing(false);
    }
  }, [form?.id, slide.form_id]);

  // Debounced live preview on code or JSON change
  useEffect(() => {
    const timer = setTimeout(() => {
      runPreview(ejsContent, dummyJsonText);
    }, 400);
    return () => clearTimeout(timer);
  }, [ejsContent, dummyJsonText, runPreview]);

  const handleSave = useCallback(async () => {
    if (!slideName.trim()) {
      showToast('Nama slide tidak boleh kosong', 'error');
      return;
    }

    let parsedDummy;
    try {
      parsedDummy = JSON.parse(dummyJsonText || '{}');
      if (!parsedDummy || typeof parsedDummy !== 'object' || Array.isArray(parsedDummy)) {
        throw new Error('Dummy data harus berupa objek JSON');
      }
    } catch (err) {
      showToast(`JSON Dummy Data tidak valid: ${err.message}`, 'error');
      setRightTab('json');
      return;
    }

    setIsSaving(true);
    try {
      const res = await api.updateInfographicSlide(slide.id, {
        slide_name: slideName.trim(),
        ejs_content: ejsContent,
        dummy_data_json: parsedDummy,
        is_active: isActive,
      });
      setIsDirty(false);
      showToast('Template slide berhasil disimpan!', 'success');
      if (onSaved) onSaved(res.data);
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan template slide', 'error');
    } finally {
      setIsSaving(false);
    }
  }, [slide.id, slideName, ejsContent, dummyJsonText, isActive, showToast, onSaved]);

  // Ctrl+S / Cmd+S shortcut
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave]);

  const insertSnippetAtCursor = (fieldKey) => {
    const snippet = `<%= ${fieldKey} %>`;
    const view = editorViewRef.current;
    if (view) {
      const { from, to } = view.state.selection.main;
      view.dispatch({
        changes: { from, to, insert: snippet },
        selection: { anchor: from + snippet.length },
      });
      view.focus();
      setIsDirty(true);
    } else {
      setEjsContent((prev) => `${prev}\n${snippet}`);
      setIsDirty(true);
    }
  };

  const copySnippet = async (fieldKey) => {
    const snippet = `<%= ${fieldKey} %>`;
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedKey(fieldKey);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      showToast('Gagal menyalin ke clipboard', 'error');
    }
  };

  const handleFormatJson = () => {
    try {
      const parsed = JSON.parse(dummyJsonText || '{}');
      setDummyJsonText(JSON.stringify(parsed, null, 2));
    } catch (err) {
      showToast(`JSON tidak valid: ${err.message}`, 'error');
    }
  };

  const handleResetDummyJson = () => {
    const defaultJson = JSON.stringify(form?.sampleData || {}, null, 2);
    setDummyJsonText(defaultJson);
    setIsDirty(true);
    showToast('Dummy JSON dikembalikan ke default form', 'info');
  };

  const filteredFields = (form?.fields || []).filter((f) => {
    if (fieldGroup !== 'all' && (f.group || 'input') !== fieldGroup) return false;
    const q = fieldSearch.trim().toLowerCase();
    if (!q) return true;
    return f.key.toLowerCase().includes(q) || f.label.toLowerCase().includes(q);
  });

  return (
    <div
      className={
        layout.fullscreen
          ? 'fixed inset-0 z-[60] flex flex-col bg-white overflow-hidden'
          : 'flex flex-col h-[calc(100vh-5.5rem)] bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden'
      }
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-900 text-white border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-colors"
          >
            <ArrowLeft size={14} />
            Kembali
          </button>

          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400">
            <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 font-bold uppercase tracking-wider text-[10px]">
              {form?.label || slide.form_id}
            </span>
            <span className="text-slate-600">/</span>
            <span className="font-mono text-slate-300">Slide #{slide.slide_order}</span>
          </div>

          <input
            type="text"
            value={slideName}
            onChange={(e) => {
              setSlideName(e.target.value);
              setIsDirty(true);
            }}
            placeholder="Nama Slide..."
            className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-bold text-white focus:outline-none focus:border-blue-400 w-44 sm:w-64"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Tata letak: ciutkan panel, word wrap, layar penuh */}
          <div className="flex items-center gap-1 bg-slate-800 rounded-lg p-0.5">
            {[
              { key: 'showVars', label: 'Variabel', on: <PanelLeftClose size={14} />, off: <PanelLeftOpen size={14} />, hint: 'panel Variabel' },
              { key: 'showPreview', label: 'Preview', on: <PanelRightClose size={14} />, off: <PanelRightOpen size={14} />, hint: 'panel Preview / JSON' },
              { key: 'wrap', label: 'Wrap', on: <WrapText size={14} />, off: <WrapText size={14} />, hint: 'pindah baris otomatis (word wrap)' },
              { key: 'fullscreen', label: layout.fullscreen ? 'Keluar layar penuh' : 'Layar penuh', on: <Minimize2 size={14} />, off: <Maximize2 size={14} />, hint: 'layar penuh' },
            ].map((b) => (
              <button
                key={b.key}
                type="button"
                onClick={() => toggleLayout(b.key)}
                aria-pressed={layout[b.key]}
                title={`${layout[b.key] ? 'Matikan' : 'Nyalakan'} ${b.hint}`}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                  layout[b.key] && b.key !== 'fullscreen' ? 'bg-slate-600 text-white' : 'text-slate-300 hover:bg-slate-700'
                }`}
              >
                {layout[b.key] ? b.on : b.off}
                <span className="hidden xl:inline">{b.label}</span>
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-300 select-none">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => {
                setIsActive(e.target.checked);
                setIsDirty(true);
              }}
              className="rounded border-slate-600 bg-slate-800 text-emerald-500 focus:ring-emerald-500"
            />
            Aktif
          </label>

          {isDirty && (
            <span className="text-[11px] font-semibold text-amber-400 hidden md:inline">
              • Belum disimpan
            </span>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-black uppercase tracking-wider shadow transition-colors"
          >
            <Save size={14} />
            {isSaving ? 'Menyimpan...' : 'Simpan (Ctrl+S)'}
          </button>
        </div>
      </div>

      {/* Main Split Screen */}
      {/* Kerangka: [Variabel | Editor kode (sisa lebar) | Preview/JSON]; panel samping bisa diciutkan */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 min-w-0 overflow-hidden">
          {/* Sidebar Referensi Variabel */}
          {!layout.showVars ? (
            <CollapsedRail side="left" label="Variabel" icon={<PanelLeftOpen size={15} />} onOpen={() => toggleLayout('showVars')} />
          ) : (
          <div className="w-full lg:w-64 bg-slate-50 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col min-h-0 max-h-56 lg:max-h-none shrink-0">
            <div className="p-3 border-b border-slate-200 bg-white">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Code2 size={13} className="text-blue-600" />
                  Variabel Input
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold text-slate-400">{filteredFields.length} field</span>
                  <button
                    type="button"
                    onClick={() => toggleLayout('showVars')}
                    title="Ciutkan panel Variabel"
                    className="p-0.5 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                  >
                    <PanelLeftClose size={14} />
                  </button>
                </span>
              </div>
              <div className="relative">
                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={fieldSearch}
                  onChange={(e) => setFieldSearch(e.target.value)}
                  placeholder="Cari variabel..."
                  className="w-full pl-7 pr-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <p className="text-[10px] text-slate-400 mt-1.5">
                Klik variabel untuk sisipkan ke kursor editor.
              </p>
              <div className="flex flex-wrap gap-1 mt-2">
                {[
                  { id: 'all', label: 'Semua' },
                  { id: 'input', label: 'Input' },
                  { id: 'computed', label: 'Olahan' },
                  { id: 'asset', label: 'Aset' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFieldGroup(tab.id)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors ${
                      fieldGroup === tab.id
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {filteredFields.map((field) => {
                const grp = field.group || 'input';
                const badgeClass =
                  grp === 'computed'
                    ? 'bg-amber-100 text-amber-700'
                    : grp === 'asset'
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-slate-100 text-slate-600';
                const badgeText =
                  grp === 'computed' ? 'Olahan' : grp === 'asset' ? 'Aset' : 'Input';

                return (
                <div
                  key={field.key}
                  className="group bg-white border border-slate-200 hover:border-blue-400 rounded-lg p-2 transition-all"
                >
                  <div className="flex items-start justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => insertSnippetAtCursor(field.key)}
                      title={`Sisipkan <%= ${field.key} %> ke kursor`}
                      className="text-left flex-1 min-w-0"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className={`px-1.5 py-0.2 rounded text-[9px] font-black uppercase shrink-0 ${badgeClass}`}>
                          {badgeText}
                        </span>
                        <span className="text-[11px] font-bold text-slate-700 group-hover:text-blue-700 truncate">
                          {field.label}
                        </span>
                      </div>
                      <code className="block text-[10px] font-mono text-blue-600 truncate mt-0.5">
                        &lt;%= {field.key} %&gt;
                      </code>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => insertSnippetAtCursor(field.key)}
                        title="Sisipkan ke kursor"
                        className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                      >
                        <PlusCircle size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => copySnippet(field.key)}
                        title="Copy tag EJS"
                        className="p-1 rounded text-slate-400 hover:text-emerald-600 hover:bg-emerald-50"
                      >
                        {copiedKey === field.key ? (
                          <Check size={13} className="text-emerald-600" />
                        ) : (
                          <Copy size={13} />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          </div>
          )}

          {/* CodeMirror HTML/EJS Editor */}
          <div className="flex-1 flex flex-col min-w-0 min-h-[50vh] lg:min-h-0 overflow-hidden bg-[#282c34]">
            <div className="px-3 py-2 bg-[#21252b] border-b border-slate-700/60 flex items-center justify-between text-[11px] text-slate-400 shrink-0">
              <span className="font-mono font-bold text-slate-300">template.ejs</span>
              <span>HTML / EJS Syntax{layout.wrap ? ' · wrap' : ''}</span>
            </div>
            <div className="flex-1 min-w-0 min-h-0 overflow-hidden">
              <CodeMirror
                value={ejsContent}
                height="100%"
                style={{ height: '100%', width: '100%' }}
                theme={oneDark}
                extensions={codeExtensions}
                onCreateEditor={(view) => {
                  editorViewRef.current = view;
                }}
                onChange={(val) => {
                  setEjsContent(val);
                  setIsDirty(true);
                }}
                className="h-full w-full text-xs"
              />
            </div>
          </div>

        {/* Right: Live Preview (1080x1350) & Dummy JSON Editor */}
        {!layout.showPreview ? (
          <CollapsedRail side="right" label="Preview / JSON" icon={<PanelRightOpen size={15} />} onOpen={() => toggleLayout('showPreview')} />
        ) : (
        <div className="w-full lg:w-[38%] lg:min-w-[360px] lg:max-w-[720px] shrink-0 flex flex-col min-w-0 min-h-[60vh] lg:min-h-0 overflow-hidden bg-slate-100 border-t lg:border-t-0 lg:border-l border-slate-200">
          {/* Right Pane Toolbar */}
          <div className="px-3 py-2 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setRightTab('preview')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold transition-all ${
                  rightTab === 'preview'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye size={13} />
                Live Preview (1080×1350)
              </button>
              <button
                type="button"
                onClick={() => setRightTab('json')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold transition-all ${
                  rightTab === 'json'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Braces size={13} />
                Dummy Data JSON
              </button>
            </div>

            {rightTab === 'preview' ? (
              <div className="flex items-center gap-2 ml-auto">
                <div className="flex items-center gap-1 text-xs text-slate-600">
                  <ZoomIn size={13} className="text-slate-400" />
                  <select
                    value={zoomMode}
                    onChange={(e) => setZoomMode(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-500"
                  >
                    {ZOOM_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.value === 'fit'
                          ? `Auto Fit (${Math.round(fitScale * 100)}%)`
                          : opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => runPreview(ejsContent, dummyJsonText)}
                  disabled={isPreviewing}
                  title="Render ulang preview"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                >
                  <RefreshCw size={12} className={isPreviewing ? 'animate-spin' : ''} />
                  Refresh
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={handleFormatJson}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                >
                  Format JSON
                </button>
                <button
                  type="button"
                  onClick={handleResetDummyJson}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-bold"
                >
                  <RotateCcw size={12} />
                  Reset Default
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => toggleLayout('showPreview')}
              title="Ciutkan panel Preview / JSON"
              className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50"
            >
              <PanelRightClose size={15} />
            </button>
          </div>

          {/* Error Banner (non-crashing EJS/JSON error) */}
          {previewError && (
            <div className="mx-3 mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2.5 shrink-0">
              <AlertTriangle size={16} className="text-red-600 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="font-black uppercase tracking-wider text-[10px] text-red-700">
                  {previewError.type || 'RENDER_ERROR'}
                  {previewError.line ? ` • Baris ${previewError.line}` : ''}
                </div>
                <pre className="mt-1 font-mono text-[11px] whitespace-pre-wrap break-words text-red-900">
                  {previewError.message}
                </pre>
              </div>
            </div>
          )}

          {/* Right Pane Content */}
          {rightTab === 'preview' ? (
            <div
              ref={previewContainerRef}
              className="flex-1 min-h-0 overflow-auto p-4 flex items-start justify-center bg-slate-200/70"
            >
              <div
                style={{
                  width: `${Math.round(1080 * activeScale)}px`,
                  height: `${Math.round(1350 * activeScale)}px`,
                }}
                className="relative shrink-0 shadow-2xl rounded-lg overflow-hidden bg-white border border-slate-300"
              >
                <iframe
                  title="Infographic Live Preview"
                  srcDoc={previewHtml}
                  sandbox="allow-same-origin"
                  style={{
                    width: '1080px',
                    height: '1350px',
                    transform: `scale(${activeScale})`,
                    transformOrigin: 'top left',
                    border: 'none',
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-auto bg-[#282c34]">
              <CodeMirror
                value={dummyJsonText}
                height="100%"
                theme={oneDark}
                extensions={jsonExtensions}
                onChange={(val) => {
                  setDummyJsonText(val);
                  setIsDirty(true);
                }}
                className="h-full text-xs"
              />
            </div>
          )}
        </div>
        )}
      </div>
    </div>
  );
}
