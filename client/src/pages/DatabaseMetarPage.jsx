import React, { useState, useEffect, useCallback, Fragment } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CloudRain,
  RefreshCw,
  DownloadCloud,
  Plus,
  UserCheck,
  Lock,
  Search,
  Trash2,
  Clock,
  CheckCircle2,
  AlertTriangle,
  X,
} from 'lucide-react';
import api from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { useApp } from '@/context/AppContext';
import { useToast } from '@/context/ToastContext';
import { useDataChange } from '@/hooks/useRealtime';
import CsvImportButton from '@/components/shared/CsvImportButton';
import { QualityBadge, QualityDetail } from '@/components/shared/QualityScore';

export default function DatabaseMetarPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { forecasters } = useApp();
  const { showToast } = useToast();
  const isAdmin =
    user?.role === 'admin' ||
    user?.role === 'superadmin' ||
    (Array.isArray(user?.roles) && (user.roles.includes('admin') || user.roles.includes('superadmin')));

  const [items, setItems] = useState([]);
  const [openQualityId, setOpenQualityId] = useState(null);
  const [syncLogs, setSyncLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Filters
  const [filterMonth, setFilterMonth] = useState(new Date().toISOString().slice(0, 7));
  const [filterDate, setFilterDate] = useState('');
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [search, setSearch] = useState('');

  // Selection for bulk observer assign
  const [selectedIds, setSelectedIds] = useState([]);

  // Manual modal
  const [showModal, setShowModal] = useState(false);
  const [formTanggal, setFormTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [formJam, setFormJam] = useState('00:00');
  const [formSandi, setFormSandi] = useState('');
  const [formObserverId, setFormObserverId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getMetarDb({
        date: filterDate || undefined,
        month: !filterDate ? filterMonth : undefined,
        unassignedOnly,
        search: search.trim() || undefined,
      });
      setItems(res.items || []);
      setSyncLogs(res.syncLogs || []);
      const ids = new Set((res.items || []).map((i) => i.id));
      setSelectedIds((prev) => prev.filter((id) => ids.has(id)));
    } catch (err) {
      setError(err.message || 'Gagal memuat database METAR.');
    } finally {
      setLoading(false);
    }
  }, [filterDate, filterMonth, unassignedOnly, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useDataChange(['metar'], loadData); // data masuk atau di-assign dari komputer lain

  const handleManualSync = async () => {
    setSyncing(true);
    setError('');
    try {
      const res = await api.syncMetarFromN8n();
      setNotice(res.message || 'Sinkronisasi METAR dari n8n selesai.');
      await loadData();
    } catch (err) {
      setError(err.message || 'Gagal mengambil METAR dari n8n.');
    } finally {
      setSyncing(false);
    }
  };

  const handleImportCsv = async (csv, fileName) => {
    setError('');
    try {
      const res = await api.importMetarCsv(csv, fileName);
      setNotice(`${fileName}: ${res.message || 'Import CSV METAR selesai.'}`);
      await loadData();
    } catch (err) {
      setError(err.message || 'Gagal import CSV METAR.');
    }
  };

  const handleSaveManual = async () => {
    setSubmitting(true);
    setError('');
    try {
      const res = await api.saveMetarManual({
        tanggal: formTanggal,
        jam: formJam,
        sandi: formSandi,
        observerId: formObserverId ? Number(formObserverId) : null,
      });
      setNotice(res.message || 'Data METAR manual berhasil disimpan.');
      setShowModal(false);
      setFormSandi('');
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelfAssign = async (id) => {
    try {
      await api.assignMetarObserver(id, { selfAssign: true });
      showToast('Observer METAR berhasil di-assign ke akun Anda.', 'success');
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleAssignSelect = async (id, observerId) => {
    if (!observerId) return;
    try {
      await api.assignMetarObserver(id, { observerId: Number(observerId) });
      showToast('Observer METAR berhasil diperbarui.', 'success');
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleBulkSelfAssign = async () => {
    if (selectedIds.length === 0) return;
    try {
      const res = await api.assignMetarObserverBulk({ ids: selectedIds, selfAssign: true });
      setSelectedIds([]);
      showToast(`${res.updatedCount} data METAR berhasil di-assign ke Anda.`, 'success');
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Hapus data METAR ini?')) return;
    try {
      await api.deleteMetarDb(id);
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === items.length) setSelectedIds([]);
    else setSelectedIds(items.map((i) => i.id));
  };

  const lastLog = syncLogs[0];

  return (
    <div className="w-full px-3 sm:px-4 mt-4 pb-12 space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-[#E6E7E8] p-5 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
            <CloudRain size={22} />
          </div>
          <div>
            <h1 className="text-lg font-black text-[#182168]">Database METAR / SPECI</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Sinkronisasi otomatis dari n8n setiap 6 jam (00, 06, 12, 18 UTC) atau Get Manual, disertai assign Observer.
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <Clock size={12} /> Jadwal Otomatis: 00, 06, 12, 18 UTC
              </span>
              {lastLog && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600">
                  Sync terakhir ({lastLog.trigger_type}): {new Date(lastLog.created_at).toLocaleString('id-ID')}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleManualSync}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 shadow-sm disabled:opacity-60"
          >
            <DownloadCloud size={15} className={syncing ? 'animate-bounce' : ''} />
            {syncing ? 'Mengambil dari n8n...' : 'Get Manual dari n8n'}
          </button>
          {isAdmin && (
            <CsvImportButton label="Import CSV GTS" onImport={handleImportCsv} onError={setError} />
          )}
          <button
            type="button"
            onClick={() => {
              setFormObserverId(user?.id ? String(user.id) : '');
              setShowModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#182168] text-white text-xs font-bold hover:bg-[#1A499A]"
          >
            <Plus size={15} />
            Input Manual
          </button>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}><X size={14} /></button>
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center justify-between">
          <span className="flex items-center gap-2"><CheckCircle2 size={15} /> {notice}</span>
          <button type="button" onClick={() => setNotice('')}><X size={14} /></button>
        </div>
      )}

      {/* Filter & Bulk Action */}
      <div className="bg-white rounded-2xl border border-[#E6E7E8] p-4 shadow-sm space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Bulan</label>
            <input
              type="month"
              value={filterMonth}
              onChange={(e) => { setFilterMonth(e.target.value); setFilterDate(''); }}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Tanggal Spesifik</label>
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Cari Sandi / Observer</label>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Cari METAR / observer..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 w-full cursor-pointer text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={unassignedOnly}
                onChange={(e) => setUnassignedOnly(e.target.checked)}
                className="rounded text-[#1A499A]"
              />
              Hanya Belum Ada Observer
            </label>
          </div>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex items-center justify-between bg-sky-50 border border-sky-200 rounded-xl px-3.5 py-2 text-xs">
            <span className="font-bold text-sky-900">{selectedIds.length} baris METAR dipilih</span>
            <button
              type="button"
              onClick={handleBulkSelfAssign}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#182168] text-white font-bold hover:bg-[#1A499A]"
            >
              <UserCheck size={13} />
              Assign Observer ke Saya ({selectedIds.length})
            </button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-black uppercase text-slate-500">
                <th className="py-3 px-3 w-8">
                  <input
                    type="checkbox"
                    checked={items.length > 0 && selectedIds.length === items.length}
                    onChange={toggleSelectAll}
                  />
                </th>
                <th className="py-3 px-3">Tanggal / Jam UTC</th>
                <th className="py-3 px-3">Sumber</th>
                <th className="py-3 px-4">Sandi METAR / SPECI</th>
                <th className="py-3 px-4">Observer</th>
                <th className="py-3 px-3 text-center" title="Kesesuaian penulisan sandi dengan Perdeputi 1/2017, dari METAR Validator">Kualitas</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className={`divide-y divide-slate-100 text-xs transition-opacity ${loading && items.length ? 'opacity-60' : ''}`}>
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400 font-semibold">Memuat data METAR...</td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400 font-semibold">
                    Belum ada data METAR. Klik &quot;Get Manual dari n8n&quot; untuk mengambil data.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const tglDisplay = String(item.tanggal_utc).slice(0, 10);
                  const isUnassigned = !item.observer_name;
                  return (
                    <Fragment key={item.id}>
                    <tr className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 px-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(item.id)}
                          onChange={() => toggleSelect(item.id)}
                        />
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-bold text-[#182168]">{tglDisplay}</div>
                        <div className="text-[11px] font-bold text-emerald-700">{item.jam_utc} UTC • {item.station_icao}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-slate-100 text-slate-700">
                          {item.source}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-800 max-w-md break-words">
                        {item.sandi_metar}
                        {item.is_latest === false && (
                          <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded-md font-sans text-[11px] font-bold bg-slate-100 text-slate-600">Versi sebelumnya</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {isUnassigned ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-bold">
                            <AlertTriangle size={12} /> Belum Di-assign
                          </span>
                        ) : (
                          <div>
                            <div className="font-bold text-slate-800">{item.observer_name}</div>
                            {item.assigned_by && (
                              <div className="text-[10px] text-slate-400">oleh {item.assigned_by}</div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <QualityBadge
                          quality={item.quality}
                          open={openQualityId === item.id}
                          onToggle={() => setOpenQualityId(openQualityId === item.id ? null : item.id)}
                        />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {isUnassigned || isAdmin ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleSelfAssign(item.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1A499A] text-white text-[11px] font-bold hover:bg-[#182168]"
                              >
                                <UserCheck size={12} />
                                {isUnassigned ? 'Assign ke Saya' : 'Ubah ke Saya'}
                              </button>
                              <select
                                value=""
                                onChange={(e) => handleAssignSelect(item.id, e.target.value)}
                                className="px-2 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold bg-white"
                                aria-label="Pilih Observer"
                              >
                                <option value="">{isUnassigned ? 'Pilih Observer...' : 'Ganti (Admin)...'}</option>
                                {forecasters.map((fc) => (
                                  <option key={fc.id} value={fc.id}>{fc.name}</option>
                                ))}
                              </select>
                            </>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 text-[11px] font-semibold">
                              <Lock size={12} /> Terkunci
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-50"
                            title="Hapus"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                    {openQualityId === item.id && item.quality && (
                      <tr className="bg-slate-50">
                        <td colSpan={7} className="py-3 px-4">
                          <QualityDetail
                            quality={item.quality}
                            refPrefix="Perdeputi 1/2017"
                            validatorLabel="METAR Validator"
                            onOpenValidator={() => navigate('/metar-validator', { state: { sandi: item.sandi_metar, refDate: tglDisplay } })}
                          />
                        </td>
                      </tr>
                    )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Input METAR Manual */}
      {showModal && (
        <div className="fixed inset-0 z-[250] flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-[#182168]">Input METAR / SPECI Manual</h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Tanggal UTC</label>
                  <input
                    type="date"
                    value={formTanggal}
                    onChange={(e) => setFormTanggal(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Jam UTC (HH:MM)</label>
                  <input
                    type="text"
                    value={formJam}
                    onChange={(e) => setFormJam(e.target.value)}
                    placeholder="00:00"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Observer (Opsional)</label>
                <select
                  value={formObserverId}
                  onChange={(e) => setFormObserverId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold"
                >
                  <option value="">-- Belum Di-assign --</option>
                  {forecasters.map((fc) => (
                    <option key={fc.id} value={fc.id}>{fc.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Sandi METAR / SPECI</label>
                <textarea
                  rows={3}
                  placeholder="METAR WATT 080000Z 11008KT 9999 FEW018 28/23 Q1010 NOSIG="
                  value={formSandi}
                  onChange={(e) => setFormSandi(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-[11px]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={submitting || !formSandi.trim()}
                  onClick={handleSaveManual}
                  className="px-4 py-2 rounded-xl bg-[#182168] text-white font-bold hover:bg-[#1A499A] disabled:opacity-50"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan METAR'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
