import React, { useState, useEffect, useCallback, Fragment } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PlaneTakeoff,
  Plus,
  UserCheck,
  Search,
  Trash2,
  RefreshCw,
  DownloadCloud,
  Lock,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  X,
} from 'lucide-react';
import api from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { useApp } from '@/context/AppContext';
import { useToast } from '@/context/ToastContext';
import { useDataChange } from '@/hooks/useRealtime';
import CsvImportButton from '@/components/shared/CsvImportButton';
import { QualityBadge, QualityDetail } from '@/components/shared/QualityScore';

export default function DatabaseTafPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { forecasters } = useApp();
  const { showToast } = useToast();
  const isAdmin =
    user?.role === 'admin' ||
    user?.role === 'superadmin' ||
    (Array.isArray(user?.roles) && (user.roles.includes('admin') || user.roles.includes('superadmin')));

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [openQualityId, setOpenQualityId] = useState(null);
  const [scheduleEnabled, setScheduleEnabled] = useState(false);

  // Filters
  const [filterMonth, setFilterMonth] = useState(new Date().toISOString().slice(0, 7));
  const [filterDate, setFilterDate] = useState('');
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [search, setSearch] = useState('');

  // Manual input modal
  const [showModal, setShowModal] = useState(false);
  const [formTanggal, setFormTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [formJam, setFormJam] = useState('00');
  const [formStation, setFormStation] = useState('WATT');
  const [formTaf, setFormTaf] = useState('');
  const [formForecasterId, setFormForecasterId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmOverwrite, setConfirmOverwrite] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getTafDb({
        date: filterDate || undefined,
        month: !filterDate ? filterMonth : undefined,
        unassignedOnly,
        search: search.trim() || undefined,
      });
      setItems(res.items || []);
      setScheduleEnabled(Boolean(res.scheduleAutoAssignEnabled));
    } catch (err) {
      setError(err.message || 'Gagal memuat database TAF.');
    } finally {
      setLoading(false);
    }
  }, [filterDate, filterMonth, unassignedOnly, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useDataChange(['taf'], loadData); // data masuk atau di-assign dari komputer lain

  const handleManualSync = async () => {
    setSyncing(true);
    setError('');
    try {
      const res = await api.syncTafFromN8n();
      setNotice(res.message || 'Sinkronisasi TAF dari n8n selesai.');
      await loadData();
    } catch (err) {
      setError(err.message || 'Gagal mengambil TAF dari n8n.');
    } finally {
      setSyncing(false);
    }
  };

  const handleImportCsv = async (csv, fileName) => {
    setError('');
    try {
      const res = await api.importTafCsv(csv, fileName);
      setNotice(`${fileName}: ${res.message || 'Import CSV TAF selesai.'}`);
      await loadData();
    } catch (err) {
      setError(err.message || 'Gagal import CSV TAF.');
    }
  };

  const handleSaveManual = async (forceUpdate = false) => {
    setSubmitting(true);
    setError('');
    try {
      const res = await api.saveTafDb({
        tanggal: formTanggal,
        jam: formJam,
        stationIcao: formStation,
        taf: formTaf,
        forecasterId: formForecasterId ? Number(formForecasterId) : null,
        forceUpdate,
      });

      if (res.status === 'CONFIRM') {
        setConfirmOverwrite(res.details);
        setSubmitting(false);
        return;
      }

      setNotice(res.message || 'Data TAF berhasil disimpan.');
      setShowModal(false);
      setConfirmOverwrite(null);
      setFormTaf('');
      await loadData();
    } catch (err) {
      setError(err.message || 'Gagal menyimpan TAF.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelfAssign = async (id) => {
    try {
      await api.assignTafForecaster(id, { selfAssign: true });
      showToast('TAF berhasil di-assign ke akun Anda.', 'success');
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleAssignSelect = async (id, forecasterId) => {
    if (!forecasterId) return;
    try {
      await api.assignTafForecaster(id, { forecasterId: Number(forecasterId) });
      showToast('Forecaster TAF berhasil diperbarui.', 'success');
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Hapus data TAF ini?')) return;
    try {
      await api.deleteTafDb(id);
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const unassignedCount = items.filter((i) => !i.forecaster_name).length;

  return (
    <div className="w-full px-3 sm:px-4 mt-4 pb-12 space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-[#E6E7E8] p-5 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#182168] text-[#FAC016] flex items-center justify-center shrink-0">
            <PlaneTakeoff size={22} />
          </div>
          <div>
            <h1 className="text-lg font-black text-[#182168]">Database TAF (TAFOR)</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Integrasi otomatis dari n8n &amp; input manual. Forecaster dapat mengklaim (assign) TAF yang dibuat.
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                Total: {items.length} TAF
              </span>
              {unassignedCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                  Belum Di-assign: {unassignedCount}
                </span>
              )}
              <button
                type="button"
                disabled={!scheduleEnabled}
                title="Pencocokan otomatis dengan jadwal dinas saat ini dinonaktifkan"
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed"
              >
                <CalendarClock size={12} />
                Auto-Assign Jadwal Dinas (Nonaktif)
              </button>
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
            onClick={loadData}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setConfirmOverwrite(null);
              setFormForecasterId(user?.role === 'forecaster' ? String(user.id) : '');
              setShowModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#182168] text-white text-xs font-bold hover:bg-[#1A499A] shadow-sm"
          >
            <Plus size={15} />
            Input TAF Manual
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

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-[#E6E7E8] p-4 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-3">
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
          <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Cari Sandi / Nama</label>
          <div className="relative">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Cari WATT / forecaster..."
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
            Hanya Belum Di-assign
          </label>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-black uppercase text-slate-500">
                <th className="py-3 px-4">Tanggal / Jam UTC</th>
                <th className="py-3 px-3">Sumber</th>
                <th className="py-3 px-4">Sandi TAF</th>
                <th className="py-3 px-4">Forecaster (Pembuat)</th>
                <th className="py-3 px-3 text-center">Skor Verif</th>
                <th className="py-3 px-3 text-center" title="Kesesuaian penulisan sandi dengan SOP, dari TAF Validator">Kualitas</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className={`divide-y divide-slate-100 text-xs transition-opacity ${loading && items.length ? 'opacity-60' : ''}`}>
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400 font-semibold">Memuat data TAF...</td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400 font-semibold">
                    Belum ada data TAF pada filter ini.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const tglDisplay = String(item.tanggal_utc).slice(0, 10);
                  const isUnassigned = !item.forecaster_name;
                  return (
                    <Fragment key={item.id}>
                    <tr className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-bold text-[#182168]">{tglDisplay}</div>
                        <div className="text-[11px] font-bold text-[#4D99D3]">{item.jam_utc}:00 UTC • {item.station_icao}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                            item.source === 'N8N'
                              ? 'bg-purple-100 text-purple-700'
                              : 'bg-sky-100 text-sky-700'
                          }`}
                        >
                          {item.source}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-800 max-w-md break-words">
                        {item.sandi_taf}
                      </td>
                      <td className="py-3 px-4">
                        {isUnassigned ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-bold">
                            <AlertTriangle size={12} /> Belum Di-assign
                          </span>
                        ) : (
                          <div>
                            <div className="font-bold text-slate-800">{item.forecaster_name}</div>
                            {item.assigned_by && (
                              <div className="text-[10px] text-slate-400">oleh {item.assigned_by}</div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        {item.verified_score !== null && item.verified_score !== undefined ? (
                          <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-black text-[11px]">
                            {Number(item.verified_score).toFixed(1)}%
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">-</span>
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
                                aria-label="Pilih Forecaster"
                              >
                                <option value="">{isUnassigned ? 'Pilih Forecaster...' : 'Ganti (Admin)...'}</option>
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
                            refPrefix="SOP"
                            validatorLabel="TAF Validator"
                            onOpenValidator={() => navigate('/taf-validator', {
                              state: { tafSlot: { tanggal: tglDisplay, jam: item.jam_utc }, sandi: item.sandi_taf, refDate: tglDisplay },
                            })}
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

      {/* Modal Input TAF Manual */}
      {showModal && (
        <div className="fixed inset-0 z-[250] flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-[#182168]">Input TAF Manual</h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            {confirmOverwrite ? (
              <div className="space-y-3 bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs">
                <p className="font-bold text-amber-900">
                  Data TAF untuk {confirmOverwrite.tanggal} jam {confirmOverwrite.jam}Z sudah ada!
                </p>
                <div className="bg-white p-2.5 rounded-lg border border-amber-200 font-mono text-[11px]">
                  <div><strong>Forecaster lama:</strong> {confirmOverwrite.existingForecaster}</div>
                  <div className="mt-1"><strong>Sandi lama:</strong> {confirmOverwrite.existingTaf}</div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setConfirmOverwrite(null)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold text-slate-600"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleSaveManual(true)}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold hover:bg-amber-700"
                  >
                    {submitting ? 'Menyimpan...' : 'Timpa Data TAF'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-3 gap-2.5">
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
                    <label className="block font-bold text-slate-600 mb-1">Jam Validitas</label>
                    <select
                      value={formJam}
                      onChange={(e) => setFormJam(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold"
                    >
                      <option value="00">00 UTC</option>
                      <option value="06">06 UTC</option>
                      <option value="12">12 UTC</option>
                      <option value="18">18 UTC</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">ICAO</label>
                    <input
                      type="text"
                      value={formStation}
                      onChange={(e) => setFormStation(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold uppercase"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">Forecaster Pembuat (Opsional)</label>
                  <select
                    value={formForecasterId}
                    onChange={(e) => setFormForecasterId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold"
                  >
                    <option value="">-- Belum Di-assign --</option>
                    {forecasters.map((fc) => (
                      <option key={fc.id} value={fc.id}>{fc.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-600 mb-1">Sandi TAF</label>
                  <textarea
                    rows={4}
                    placeholder="TAF WATT 082300Z 0900/1000 11010KT 9999 FEW018 ..."
                    value={formTaf}
                    onChange={(e) => setFormTaf(e.target.value)}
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
                    disabled={submitting || !formTaf.trim()}
                    onClick={() => handleSaveManual(false)}
                    className="px-4 py-2 rounded-xl bg-[#182168] text-white font-bold hover:bg-[#1A499A] disabled:opacity-50"
                  >
                    {submitting ? 'Menyimpan...' : 'Simpan TAF'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
