import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  FileSpreadsheet,
  ScanText,
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Loader2,
} from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import {
  parseScheduleSheet,
  parseCellValue,
  buildCodeInfo,
  cleanPersonName,
} from '../../utils/scheduleCsvParser';

function normalizeName(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findBestEmployeeMatch(sourceName, employees) {
  const normSource = normalizeName(cleanPersonName(sourceName));
  if (!normSource) return '';

  // 1. Exact match on display_name or username
  for (const emp of employees) {
    if (
      normalizeName(emp.display_name) === normSource ||
      normalizeName(emp.username) === normSource
    ) {
      return String(emp.user_id);
    }
  }

  // 2. Substring / token overlap match
  const sourceTokens = normSource.split(' ').filter((t) => t.length >= 2);
  let bestId = '';
  let bestScore = 0;

  for (const emp of employees) {
    const target = normalizeName(emp.display_name || emp.username);
    if (!target) continue;
    if (target.includes(normSource) || normSource.includes(target)) {
      return String(emp.user_id);
    }
    const targetTokens = target.split(' ').filter((t) => t.length >= 2);
    const matches = sourceTokens.filter((t) => targetTokens.includes(t)).length;
    if (matches > bestScore) {
      bestScore = matches;
      bestId = String(emp.user_id);
    }
  }

  return bestScore > 0 ? bestId : '';
}

export default function ScheduleImportModal({
  open,
  onClose,
  schedule,
  daysInMonth,
  employees = [],
  shiftCodes = [],
  onImported,
}) {
  const { showToast } = useToast();
  const [modeTab, setModeTab] = useState('sheet'); // 'sheet' | 'ocr'
  const [sheetText, setSheetText] = useState('');
  const [ocrFile, setOcrFile] = useState(null);
  const [ocrPreviewUrl, setOcrPreviewUrl] = useState('');
  const [parsing, setParsing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [importMode, setImportMode] = useState('overwrite'); // 'overwrite' | 'fill_empty'
  const [parsedRows, setParsedRows] = useState([]); // [{ sourceName, matchedUserId, cells }]

  const shiftCodeMap = useMemo(() => {
    const map = new Map();
    for (const sc of shiftCodes) {
      map.set(sc.code.toUpperCase(), sc);
    }
    return map;
  }, [shiftCodes]);

  useEffect(() => {
    if (!open) {
      setSheetText('');
      setOcrFile(null);
      setOcrPreviewUrl('');
      setParsedRows([]);
      setParsing(false);
      setApplying(false);
    }
  }, [open]);

  useEffect(() => {
    if (!ocrFile) {
      setOcrPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(ocrFile);
    setOcrPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [ocrFile]);

  // Support Ctrl+V image paste when OCR tab is active
  useEffect(() => {
    if (!open || modeTab !== 'ocr') return;
    const handlePaste = (e) => {
      const items = e.clipboardData?.items || [];
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            setOcrFile(file);
            showToast('Gambar jadwal ditempel dari clipboard', 'info');
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [open, modeTab, showToast]);

  // Summary metrics (sel sudah dinormalkan menjadi { code, code2? }; kode tak dikenal ada di issues)
  const stats = useMemo(() => {
    let matchedRows = 0;
    let validCells = 0;
    let doubleCells = 0;
    let unknownCodes = 0;
    for (const r of parsedRows) {
      if (r.matchedUserId) matchedRows++;
      for (const cell of Object.values(r.cells || {})) {
        if (!cell?.code) continue;
        validCells++;
        if (cell.code2) doubleCells++;
      }
      unknownCodes += (r.issues || []).length;
    }
    return { matchedRows, validCells, doubleCells, unknownCodes };
  }, [parsedRows]);

  if (!open || !schedule) return null;

  const hydrateParsedRows = (rawRows) => {
    const codeInfo = buildCodeInfo(shiftCodes);
    const mapped = rawRows.map((row) => {
      // Hasil OCR berisi string kode; hasil parser CSV sudah { code, code2? }.
      const cells = {};
      const issues = [...(row.issues || [])];
      for (const [day, val] of Object.entries(row.cells || {})) {
        if (val && typeof val === 'object') {
          if (val.code) cells[day] = val;
          continue;
        }
        const parsed = parseCellValue(val, codeInfo);
        if (parsed.error) issues.push({ day: Number(day), raw: val, message: parsed.error });
        else if (parsed.code) cells[day] = parsed.code2 ? { code: parsed.code, code2: parsed.code2 } : { code: parsed.code };
      }
      return {
        sourceName: row.name || '',
        matchedUserId: findBestEmployeeMatch(row.name, employees),
        cells,
        issues,
      };
    });
    setParsedRows(mapped);
  };

  const handleParseSheet = () => {
    if (!sheetText.trim()) {
      showToast('Tempel data tabel dari Excel / Google Sheets terlebih dahulu.', 'error');
      return;
    }
    const rows = parseScheduleSheet(sheetText, daysInMonth, shiftCodes);
    if (rows.length === 0) {
      showToast('Tidak ada baris jadwal yang terbaca. Pastikan ada kolom nama dan kolom tanggal 1, 2, 3, …', 'error');
      return;
    }
    hydrateParsedRows(rows);
    showToast(`${rows.length} baris berhasil dibaca dari sheet`, 'success');
  };

  const handleSheetFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result || '');
      setSheetText(text);
      const rows = parseScheduleSheet(text, daysInMonth, shiftCodes);
      hydrateParsedRows(rows);
      if (rows.length > 0) {
        showToast(`${rows.length} baris dibaca dari ${file.name}`, 'success');
      } else {
        showToast(`Tidak ada baris jadwal yang terbaca dari ${file.name}.`, 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadTemplate = () => {
    const header = ['No.', 'NAMA', ...Array.from({ length: daysInMonth }, (_, i) => i + 1)].join(',');
    const body = employees
      .map((emp, i) => `${i + 1},"${(emp.display_name || emp.username || '').replace(/"/g, '""')}"` + ','.repeat(daysInMonth))
      .join('\n');
    const blob = new Blob([`${header}\n${body}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `template_jadwal_${schedule.year}_${String(schedule.month).padStart(2, '0')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunOcr = async () => {
    if (!ocrFile) {
      showToast('Pilih atau tempel gambar jadwal terlebih dahulu.', 'error');
      return;
    }
    setParsing(true);
    try {
      const fd = new FormData();
      fd.append('image', ocrFile);
      const res = await api.ocrParseSchedule(schedule.id, fd);
      const rows = res?.rows || [];
      if (rows.length === 0) {
        showToast('OCR tidak menemukan baris jadwal pada gambar ini.', 'error');
      } else {
        hydrateParsedRows(rows);
        showToast(`OCR selesai: ${rows.length} baris pegawai terbaca`, 'success');
      }
    } catch (err) {
      showToast(err.message || 'Gagal menjalankan OCR gambar', 'error');
    } finally {
      setParsing(false);
    }
  };

  const handleApplyToMatrix = async () => {
    const validRows = parsedRows
      .filter((r) => r.matchedUserId && Object.keys(r.cells || {}).length > 0)
      .map((r) => ({
        user_id: Number(r.matchedUserId),
        cells: r.cells,
      }));

    if (validRows.length === 0) {
      showToast('Belum ada baris pegawai yang cocok untuk diterapkan.', 'error');
      return;
    }

    setApplying(true);
    try {
      const res = await api.bulkImportSchedule(schedule.id, {
        rows: validRows,
        mode: importMode,
      });
      showToast(
        `Berhasil menerapkan ${res.updatedCount} sel jadwal${res.doubleCount ? `, ${res.doubleCount} sel 2 shift` : ''}${res.skippedCount ? ` (${res.skippedCount} dilewati)` : ''}`,
        'success'
      );
      if (onImported) await onImported();
      onClose();
    } catch (err) {
      showToast(err.message || 'Gagal menerapkan data jadwal ke matriks', 'error');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div>
            <h3 className="text-sm font-black text-[#182168] uppercase tracking-wider flex items-center gap-2">
              <FileSpreadsheet size={16} className="text-[#1A499A]" />
              Import Jadwal (Sheet / OCR Gambar)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Isi matriks jadwal secara massal dengan copy-paste Excel/Google Sheets, file CSV, atau scan gambar (OCR).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
          >
            <X size={18} />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-5 pt-3 border-b border-slate-100 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setModeTab('sheet')}
            className={`px-3.5 py-2 rounded-t-xl text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5 border-b-2 transition-colors ${
              modeTab === 'sheet'
                ? 'border-[#182168] text-[#182168] bg-blue-50/50'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileSpreadsheet size={14} /> Input dari Sheet / CSV
          </button>
          <button
            type="button"
            onClick={() => setModeTab('ocr')}
            className={`px-3.5 py-2 rounded-t-xl text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5 border-b-2 transition-colors ${
              modeTab === 'ocr'
                ? 'border-[#182168] text-[#182168] bg-blue-50/50'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <ScanText size={14} /> Scan OCR Gambar
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {modeTab === 'sheet' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-600">
                  Unggah file <strong>CSV</strong> jadwal (format sheet Jadwal Dinas Operasional bisa langsung dipakai) atau tempel tabel dari <strong>Excel / Google Sheets</strong> yang berisi kolom nama dan kolom tanggal 1 s/d {daysInMonth}. Sel 2 shift seperti <code>OPOS</code> / <code>FM2 F3</code> dan sel gabungan <code>CUTI TAHUNAN</code> dikenali otomatis.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                  >
                    <Download size={13} /> Template CSV
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-bold cursor-pointer">
                    <Upload size={13} /> Upload CSV/TSV
                    <input
                      type="file"
                      accept=".csv,.tsv,.txt"
                      onChange={handleSheetFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <textarea
                value={sheetText}
                onChange={(e) => setSheetText(e.target.value)}
                rows={6}
                placeholder={`Nama\t1\t2\t3\t4\t5\nBudi Santoso\tP\tP\tS\tM\tL\nSiti Aminah\tS\tM\tL\tP\tP`}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-mono text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#1A499A]/30"
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleParseSheet}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#182168] hover:bg-[#1A499A] text-white text-xs font-black uppercase tracking-wider"
                >
                  <CheckCircle2 size={14} /> Parse Data Sheet
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="border-2 border-dashed border-slate-300 rounded-2xl p-5 bg-slate-50/70 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-700">
                    Unggah foto/screenshot tabel jadwal dinas atau tekan <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-[10px]">Ctrl+V</kbd> langsung di sini.
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Mendukung PNG, JPG, WEBP (maks. 10 MB). AI Vision akan membaca nama pegawai dan kode shift per tanggal.
                  </p>
                  <label className="inline-flex items-center gap-1.5 mt-2 px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer shadow-xs">
                    <Upload size={14} /> Pilih Gambar Jadwal
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => setOcrFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>
                </div>

                {ocrPreviewUrl && (
                  <div className="shrink-0">
                    <img
                      src={ocrPreviewUrl}
                      alt="Preview Jadwal OCR"
                      className="h-28 w-auto rounded-xl border border-slate-200 object-contain bg-white shadow-xs"
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!ocrFile || parsing}
                  onClick={handleRunOcr}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#182168] hover:bg-[#1A499A] disabled:opacity-50 text-white text-xs font-black uppercase tracking-wider"
                >
                  {parsing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                  {parsing ? 'Membaca Tabel Jadwal...' : 'Jalankan OCR (AI Vision)'}
                </button>
              </div>
            </div>
          )}

          {/* Preview & Mapping Table */}
          {parsedRows.length > 0 && (
            <div className="border-t border-slate-200 pt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-[#182168] font-bold">
                    {parsedRows.length} Baris Terbaca
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold">
                    {stats.matchedRows} Pegawai Cocok
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold">
                    {stats.validCells} Sel Shift Valid
                  </span>
                  {stats.doubleCells > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-yellow-50 text-yellow-800 border border-yellow-200 font-bold">
                      {stats.doubleCells} Sel 2 Shift
                    </span>
                  )}
                  {stats.unknownCodes > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 font-bold inline-flex items-center gap-1">
                      <AlertTriangle size={12} /> {stats.unknownCodes} Kode Tidak Dikenal (akan dilewati)
                    </span>
                  )}
                </div>

                <select
                  value={importMode}
                  onChange={(e) => setImportMode(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-700"
                >
                  <option value="overwrite">Timpa sel yang sudah terisi</option>
                  <option value="fill_empty">Hanya isi sel yang kosong</option>
                </select>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-auto max-h-72">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2 font-black text-slate-600 whitespace-nowrap">Nama Sumber</th>
                      <th className="px-3 py-2 font-black text-slate-600 whitespace-nowrap">Cocokkan Pegawai Sistem</th>
                      <th className="px-3 py-2 font-black text-slate-600">Preview Shift (Tgl 1–{daysInMonth})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedRows.map((row, idx) => (
                      <tr key={idx} className={!row.matchedUserId ? 'bg-amber-50/40' : ''}>
                        <td className="px-3 py-2 font-semibold text-slate-700 whitespace-nowrap">
                          {row.sourceName}
                        </td>
                        <td className="px-3 py-2">
                          <select
                            value={row.matchedUserId}
                            onChange={(e) => {
                              const val = e.target.value;
                              setParsedRows((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, matchedUserId: val } : item))
                              );
                            }}
                            className={`w-56 rounded-lg border px-2 py-1 text-xs font-semibold ${
                              row.matchedUserId
                                ? 'border-slate-200 bg-white text-slate-800'
                                : 'border-amber-300 bg-amber-50 text-amber-800'
                            }`}
                          >
                            <option value="">-- Lewati Baris Ini --</option>
                            {employees.map((emp) => (
                              <option key={emp.user_id} value={String(emp.user_id)}>
                                {emp.display_name || emp.username} ({emp.division})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap gap-1">
                            {Array.from({ length: daysInMonth }, (_, dIdx) => {
                              const d = String(dIdx + 1);
                              const cell = row.cells?.[d];
                              if (!cell?.code) return null;
                              const meta = shiftCodeMap.get(String(cell.code).toUpperCase());
                              const meta2 = cell.code2 ? shiftCodeMap.get(String(cell.code2).toUpperCase()) : null;
                              const label = cell.code2 ? `${cell.code}/${cell.code2}` : cell.code;
                              const style = meta2
                                ? {
                                    background: `linear-gradient(135deg, ${meta?.color_hex || '#fff'} 50%, ${meta2.color_hex} 50%)`,
                                    color: '#0f172a',
                                  }
                                : meta
                                  ? { backgroundColor: meta.color_hex, color: meta.text_color_hex }
                                  : undefined;
                              return (
                                <span
                                  key={d}
                                  title={`Tgl ${d}: ${label}${meta ? ` (${meta.name}${meta2 ? ` + ${meta2.name}` : ''})` : ''}`}
                                  style={style}
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-black border ${
                                    cell.code2 ? 'border-yellow-400 ring-1 ring-yellow-300' : 'border-slate-300'
                                  }`}
                                >
                                  {d}:{label}
                                </span>
                              );
                            })}
                            {(row.issues || []).map((iss) => (
                              <span
                                key={`iss-${iss.day}`}
                                title={iss.message}
                                className="px-1.5 py-0.5 rounded text-[10px] font-black border bg-red-100 text-red-700 border-red-300"
                              >
                                {iss.day}:{iss.raw} ✕
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-600"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={applying || stats.matchedRows === 0 || stats.validCells === 0}
            onClick={handleApplyToMatrix}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black uppercase tracking-wider shadow-sm"
          >
            {applying ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
            {applying ? 'Menyimpan...' : 'Terapkan ke Matriks'}
          </button>
        </div>
      </div>
    </div>
  );
}
