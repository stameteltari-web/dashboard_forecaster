import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  CalendarDays,
  ArrowLeftRight,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ClipboardCheck,
  Printer,
  Send,
  History,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const PROTECTED_CODES = new Set(['CUTI', 'DL', 'TB', 'POSMET']);

function getWitaTodayInfo() {
  const now = new Date();
  const dateStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const [year, month, day] = dateStr.split('-').map(Number);
  return { dateStr, year, month, day };
}

export default function JadwalDinasPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const witaToday = useMemo(() => getWitaTodayInfo(), []);

  const [month, setMonth] = useState(witaToday.month);
  const [year, setYear] = useState(witaToday.year);
  const [activeTab, setActiveTab] = useState('schedule'); // 'schedule' | 'swap' | 'history'

  const [scheduleData, setScheduleData] = useState(null);
  const [todaySop, setTodaySop] = useState(null);
  const [swaps, setSwaps] = useState([]);
  const [loading, setLoading] = useState(true);

  // Swap form state
  const [swapForm, setSwapForm] = useState({
    requester_date: witaToday.dateStr,
    target_id: '',
    target_date: witaToday.dateStr,
    reason: '',
  });
  const [reqMonthCache, setReqMonthCache] = useState(null);
  const [tgtMonthCache, setTgtMonthCache] = useState(null);
  const [submittingSwap, setSubmittingSwap] = useState(false);

  const loadAll = useCallback(async (m = month, y = year) => {
    setLoading(true);
    try {
      const [mySched, mySop, swapList] = await Promise.all([
        api.getMySchedule(m, y),
        api.getMyTodaySop(),
        api.getShiftSwaps(),
      ]);
      setScheduleData(mySched);
      setTodaySop(mySop);
      setSwaps(swapList || []);
    } catch (err) {
      showToast(err.message || 'Gagal memuat jadwal dinas', 'error');
    } finally {
      setLoading(false);
    }
  }, [month, year, showToast]);

  useEffect(() => {
    loadAll(month, year);
  }, [month, year, loadAll]);

  // Fetch schedule data for requester_date's month & target_date's month for strict frontend validation
  useEffect(() => {
    if (!swapForm.requester_date) return;
    const [y, m] = swapForm.requester_date.split('-').map(Number);
    if (!y || !m) return;
    api.getMySchedule(m, y).then(setReqMonthCache).catch(() => setReqMonthCache(null));
  }, [swapForm.requester_date]);

  useEffect(() => {
    if (!swapForm.target_date) return;
    const [y, m] = swapForm.target_date.split('-').map(Number);
    if (!y || !m) return;
    api.getMySchedule(m, y).then(setTgtMonthCache).catch(() => setTgtMonthCache(null));
  }, [swapForm.target_date]);

  const shiftCodes = scheduleData?.shiftCodes || [];
  const shiftCodeMap = useMemo(() => {
    const map = new Map();
    shiftCodes.forEach((c) => map.set(c.code, c));
    return map;
  }, [shiftCodes]);

  const myEntryMap = useMemo(() => {
    const map = new Map();
    (scheduleData?.myEntries || []).forEach((e) => map.set(e.duty_date, e));
    return map;
  }, [scheduleData?.myEntries]);

  const daysList = useMemo(() => {
    const daysInMonth = new Date(year, month, 0).getDate();
    const arr = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dow = new Date(Date.UTC(year, month - 1, d)).getUTCDay();
      const entry = myEntryMap.get(dateStr);
      const sc = entry ? shiftCodeMap.get(entry.shift_code) : null;
      arr.push({
        day: d,
        dateStr,
        isWeekend: dow === 0 || dow === 6,
        isToday: dateStr === witaToday.dateStr,
        entry,
        shiftCode: sc,
      });
    }
    return arr;
  }, [year, month, myEntryMap, shiftCodeMap, witaToday.dateStr]);

  // Frontend strict validation for shift swap
  const swapValidationError = useMemo(() => {
    const { requester_date, target_id, target_date } = swapForm;
    if (!requester_date || !target_date) return 'Pilih tanggal shift pengaju dan tanggal tujuan.';

    // 1. Tidak boleh hari sebelumnya
    if (requester_date < witaToday.dateStr || target_date < witaToday.dateStr) {
      return 'Tukar dinas ditolak: Tanggal shift tidak boleh kurang dari hari ini.';
    }

    // 2. Validasi jadwal bulan depan / status PUBLISHED
    const checkSched = (dateStr, cache) => {
      if (!cache) return null;
      const [y, m] = dateStr.split('-').map(Number);
      const isFutureMonth = y > witaToday.year || (y === witaToday.year && m > witaToday.month);
      if (!cache.schedule || cache.schedule.status === 'DRAFT') {
        return isFutureMonth
          ? 'Tukar dinas ditolak: Jadwal untuk bulan depan belum diterbitkan oleh Admin.'
          : 'Tukar dinas ditolak: Jadwal untuk bulan tersebut belum diterbitkan oleh Admin.';
      }
      if (cache.schedule.status === 'ARCHIVED') {
        return 'Tukar dinas ditolak: Jadwal bulan tersebut sudah diarsipkan.';
      }
      return null;
    };

    const reqSchedErr = checkSched(requester_date, reqMonthCache);
    if (reqSchedErr) return reqSchedErr;
    const tgtSchedErr = checkSched(target_date, tgtMonthCache);
    if (tgtSchedErr) return tgtSchedErr;

    // 3. Proteksi Cuti & Status Non-Aktif
    const myEntryOnReq = reqMonthCache?.myEntries?.find((e) => e.duty_date === requester_date);
    if (!myEntryOnReq) {
      return `Anda belum memiliki jadwal pada tanggal ${requester_date}.`;
    }
    if (PROTECTED_CODES.has(myEntryOnReq.shift_code)) {
      return `Tukar dinas ditolak: Anda berstatus ${myEntryOnReq.shift_code} pada tanggal ${requester_date} dan tidak dapat menukarkan tanggal tersebut.`;
    }

    if (!target_id) return 'Pilih rekan Forecaster tujuan.';

    const tgtEntryOnTgt = tgtMonthCache?.peerEntries?.find(
      (e) => Number(e.user_id) === Number(target_id) && e.duty_date === target_date
    );
    if (!tgtEntryOnTgt) {
      return `Rekan tujuan belum memiliki jadwal pada tanggal ${target_date}.`;
    }
    if (PROTECTED_CODES.has(tgtEntryOnTgt.shift_code)) {
      return `Tukar dinas ditolak: Rekan tujuan sedang berstatus ${tgtEntryOnTgt.shift_code} pada tanggal ${target_date}.`;
    }

    const tgtOnReqDate = reqMonthCache?.peerEntries?.find(
      (e) => Number(e.user_id) === Number(target_id) && e.duty_date === requester_date
    );
    if (tgtOnReqDate && PROTECTED_CODES.has(tgtOnReqDate.shift_code)) {
      return `Tukar dinas ditolak: Rekan tujuan sedang berstatus ${tgtOnReqDate.shift_code} pada tanggal ${requester_date}.`;
    }

    const myOnTgtDate = tgtMonthCache?.myEntries?.find((e) => e.duty_date === target_date);
    if (myOnTgtDate && PROTECTED_CODES.has(myOnTgtDate.shift_code)) {
      return `Tukar dinas ditolak: Anda sedang berstatus ${myOnTgtDate.shift_code} pada tanggal ${target_date}.`;
    }

    return null;
  }, [swapForm, reqMonthCache, tgtMonthCache, witaToday]);

  const handleCreateSwap = async (e) => {
    e.preventDefault();
    if (swapValidationError) {
      showToast(swapValidationError, 'error');
      return;
    }
    setSubmittingSwap(true);
    try {
      await api.createShiftSwap({
        target_id: Number(swapForm.target_id),
        requester_date: swapForm.requester_date,
        target_date: swapForm.target_date,
        reason: swapForm.reason,
      });
      showToast('Pengajuan tukar dinas terkirim ke rekan tujuan!', 'success');
      setSwapForm((p) => ({ ...p, reason: '' }));
      loadAll(month, year);
    } catch (err) {
      showToast(err.message || 'Gagal mengajukan tukar dinas', 'error');
    } finally {
      setSubmittingSwap(false);
    }
  };

  const handlePeerRespond = async (id, action) => {
    try {
      await api.respondShiftSwapPeer(id, action);
      showToast(
        action === 'APPROVE'
          ? 'Permintaan disetujui, menunggu persetujuan final Admin.'
          : 'Permintaan tukar dinas ditolak.',
        'success'
      );
      loadAll(month, year);
    } catch (err) {
      showToast(err.message || 'Gagal merespon permintaan', 'error');
    }
  };

  const handleCancelSwap = async (id) => {
    try {
      await api.cancelShiftSwap(id);
      showToast('Pengajuan tukar dinas dibatalkan.', 'info');
      loadAll(month, year);
    } catch (err) {
      showToast(err.message || 'Gagal membatalkan pengajuan', 'error');
    }
  };

  const incomingPending = useMemo(
    () => swaps.filter((s) => Number(s.target_id) === Number(user?.id) && s.status === 'PENDING_PEER'),
    [swaps, user?.id]
  );

  const peers = scheduleData?.peers || reqMonthCache?.peers || [];

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      {/* Header & Summary Cards */}
      <div className="bg-gradient-to-br from-[#182168] to-[#1A499A] rounded-2xl p-5 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#4D99D3]">
              Operasional Stasiun Meteorologi El Tari (WITA)
            </p>
            <h1 className="text-xl font-black mt-0.5">
              Jadwal Dinas & Tukar Shift — {user?.display_name || user?.username}
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('schedule')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                activeTab === 'schedule'
                  ? 'bg-[#FAC016] text-[#182168]'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <CalendarDays size={14} className="inline mr-1.5" />
              Jadwal Saya
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('swap')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all inline-flex items-center gap-1.5 ${
                activeTab === 'swap'
                  ? 'bg-[#FAC016] text-[#182168]'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <ArrowLeftRight size={14} />
              Tukar Dinas
              {incomingPending.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px]">
                  {incomingPending.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all inline-flex items-center gap-1.5 ${
                activeTab === 'history'
                  ? 'bg-[#FAC016] text-[#182168]'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <History size={14} />
              Riwayat Tukar
            </button>
          </div>
        </div>

        {/* Highlight Hari Ini, Shift Berikutnya, Total Hari & Jam */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <div className="bg-white/10 border border-white/15 rounded-xl p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/70">
              Shift Hari Ini ({witaToday.dateStr})
            </p>
            {todaySop?.activeShift ? (
              <div className="mt-1.5 flex items-center gap-2">
                <span
                  style={{
                    backgroundColor: todaySop.activeShift.color_hex,
                    color: todaySop.activeShift.text_color_hex,
                  }}
                  className="px-2.5 py-1 rounded-lg text-xs font-black"
                >
                  {todaySop.activeShift.code}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">{todaySop.activeShift.name}</p>
                  <p className="text-[10px] text-[#FAC016] font-semibold">
                    {todaySop.activeShift.start_time
                      ? `${todaySop.activeShift.start_time.slice(0, 5)} – ${todaySop.activeShift.end_time.slice(0, 5)} WITA`
                      : 'Non-Dinas Operasional'}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs font-semibold text-white/60 mt-2 italic">
                Belum ada jadwal terbit hari ini
              </p>
            )}
          </div>

          <div className="bg-white/10 border border-white/15 rounded-xl p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/70">
              Shift Berikutnya
            </p>
            {todaySop?.nextEntry && todaySop?.nextShift ? (
              <div className="mt-1.5 flex items-center gap-2">
                <span
                  style={{
                    backgroundColor: todaySop.nextShift.color_hex,
                    color: todaySop.nextShift.text_color_hex,
                  }}
                  className="px-2.5 py-1 rounded-lg text-xs font-black"
                >
                  {todaySop.nextShift.code}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold">{todaySop.nextEntry.duty_date}</p>
                  <p className="text-[10px] text-white/75 truncate">{todaySop.nextShift.name}</p>
                </div>
              </div>
            ) : (
              <p className="text-xs font-semibold text-white/60 mt-2 italic">
                Tidak ada data shift berikutnya
              </p>
            )}
          </div>

          <div className="bg-white/10 border border-white/15 rounded-xl p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/70">
              Total Hari Dinas ({MONTH_NAMES[month - 1]})
            </p>
            <p className="text-2xl font-black text-[#FAC016] mt-1">
              {scheduleData?.mySummary?.total_days ?? 0}{' '}
              <span className="text-xs font-bold text-white/80">Hari</span>
            </p>
          </div>

          <div className="bg-white/10 border border-white/15 rounded-xl p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/70">
              Total Jam Dinas ({MONTH_NAMES[month - 1]})
            </p>
            <p className="text-2xl font-black text-[#8DC341] mt-1">
              {scheduleData?.mySummary?.total_hours ?? 0}{' '}
              <span className="text-xs font-bold text-white/80">Jam</span>
            </p>
          </div>
        </div>
      </div>

      {/* TAB 1: JADWAL SAYA + PANEL SOP AKTIF */}
      {activeTab === 'schedule' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Kalender Jadwal Pribadi */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <select
                  value={month}
                  onChange={(e) => setMonth(Number(e.target.value))}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-700"
                >
                  {MONTH_NAMES.map((n, i) => (
                    <option key={i + 1} value={i + 1}>
                      {n}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  value={year}
                  min={2024}
                  max={2035}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="w-20 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-700"
                />
              </div>

              {scheduleData?.schedule?.id && scheduleData.schedule.status !== 'DRAFT' && (
                <a
                  href={api.getSchedulePdfUrl(scheduleData.schedule.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                >
                  <Printer size={14} /> Lihat PDF Jadwal Stasiun
                </a>
              )}
            </div>

            {loading ? (
              <div className="py-12 text-center text-xs text-slate-400">Memuat jadwal...</div>
            ) : !scheduleData?.schedule || scheduleData.schedule.status === 'DRAFT' ? (
              <div className="py-12 text-center space-y-2 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <AlertTriangle size={28} className="mx-auto text-amber-500" />
                <p className="text-sm font-bold text-slate-700">
                  Jadwal {MONTH_NAMES[month - 1]} {year} belum diterbitkan oleh Admin.
                </p>
                <p className="text-xs text-slate-400">
                  Jadwal akan muncul otomatis di sini setelah Admin mengubah status menjadi PUBLISHED.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
                {daysList.map((d) => (
                  <div
                    key={d.dateStr}
                    className={`rounded-xl border p-2.5 flex flex-col justify-between min-h-[76px] ${
                      d.isToday
                        ? 'ring-2 ring-[#182168] border-[#182168] bg-blue-50/40'
                        : d.isWeekend
                        ? 'border-red-200 bg-red-50/30'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs font-black ${
                          d.isToday
                            ? 'text-[#182168]'
                            : d.isWeekend
                            ? 'text-red-600'
                            : 'text-slate-600'
                        }`}
                      >
                        {d.day}
                      </span>
                      {d.isToday && (
                        <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-[#182168] text-[#FAC016]">
                          Hari Ini
                        </span>
                      )}
                    </div>

                    {d.shiftCode ? (
                      <div className="mt-2">
                        <span
                          style={{
                            backgroundColor: d.shiftCode.color_hex,
                            color: d.shiftCode.text_color_hex,
                          }}
                          className="inline-block w-full text-center py-1 rounded-lg border border-slate-300 text-xs font-black"
                          title={d.shiftCode.name}
                        >
                          {d.shiftCode.code}
                          {d.entry?.shift_code_2 ? `/${d.entry.shift_code_2}` : ''}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[10px] text-slate-300 text-center mt-2">—</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Panel SOP Aktif Otomatis */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <ClipboardCheck size={18} className="text-[#1A499A]" />
              <div>
                <h2 className="text-xs font-black uppercase tracking-wider text-[#182168]">
                  Panel SOP Aktif Otomatis
                </h2>
                <p className="text-[11px] text-slate-400">
                  Sinkronisasi shift hari ini ({todaySop?.witaTime || '--:--'} WITA)
                </p>
              </div>
            </div>

            {todaySop?.activeShift ? (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center gap-2">
                    <span
                      style={{
                        backgroundColor: todaySop.activeShift.color_hex,
                        color: todaySop.activeShift.text_color_hex,
                      }}
                      className="px-2.5 py-0.5 rounded-md border border-slate-300 text-xs font-black"
                    >
                      {todaySop.activeShift.code}
                    </span>
                    <span className="text-xs font-bold text-slate-700">
                      {todaySop.activeShift.name}
                    </span>
                  </div>
                </div>

                {(todaySop.sopItems || []).length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-4 text-center">
                    Tidak ada tugas SOP operasional untuk status/kode shift ini.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {todaySop.sopItems.map((item, idx) => (
                      <li
                        key={item.id || idx}
                        className="flex items-start gap-2.5 p-2.5 rounded-xl bg-blue-50/40 border border-blue-100 text-xs font-semibold text-slate-700"
                      >
                        <span className="w-5 h-5 rounded-full bg-[#182168] text-white text-[10px] font-black flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span>{item.task}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic py-8 text-center">
                Belum ada shift terjadwal untuk Anda hari ini.
              </p>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: FORM TUKAR DINAS & PERMINTAAN MASUK */}
      {activeTab === 'swap' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Form Pengajuan */}
          <form
            onSubmit={handleCreateSwap}
            className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4"
          >
            <h2 className="text-sm font-black text-[#182168] uppercase tracking-wider flex items-center gap-2">
              <ArrowLeftRight size={16} className="text-[#1A499A]" />
              Ajukan Tukar Dinas (Shift Swap)
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-600 mb-1">Tanggal Shift Anda</label>
                <input
                  type="date"
                  min={witaToday.dateStr}
                  required
                  value={swapForm.requester_date}
                  onChange={(e) => setSwapForm((p) => ({ ...p, requester_date: e.target.value }))}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-600 mb-1">Tanggal Shift Tujuan</label>
                <input
                  type="date"
                  min={witaToday.dateStr}
                  required
                  value={swapForm.target_date}
                  onChange={(e) => setSwapForm((p) => ({ ...p, target_date: e.target.value }))}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 font-semibold"
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-600 mb-1">Rekan Forecaster Tujuan</label>
              <select
                required
                value={swapForm.target_id}
                onChange={(e) => setSwapForm((p) => ({ ...p, target_id: e.target.value }))}
                className="w-full border border-slate-200 rounded-xl px-3 py-2 font-semibold"
              >
                <option value="">-- Pilih Rekan Forecaster --</option>
                {peers.map((p) => {
                  const pShift = tgtMonthCache?.peerEntries?.find(
                    (e) => Number(e.user_id) === Number(p.id) && e.duty_date === swapForm.target_date
                  );
                  return (
                    <option key={p.id} value={p.id}>
                      {p.display_name || p.username}
                      {pShift ? ` [Shift ${swapForm.target_date}: ${pShift.shift_code}${pShift.shift_code_2 ? `/${pShift.shift_code_2}` : ''}]` : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-600 mb-1">Alasan Tukar Dinas</label>
              <textarea
                rows={3}
                value={swapForm.reason}
                onChange={(e) => setSwapForm((p) => ({ ...p, reason: e.target.value }))}
                placeholder="Contoh: Ada keperluan keluarga mendesak..."
                className="w-full border border-slate-200 rounded-xl px-3 py-2 font-medium resize-none"
              />
            </div>

            {swapValidationError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-start gap-2">
                <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                <span>{swapValidationError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={Boolean(swapValidationError) || submittingSwap}
              className="w-full py-2.5 rounded-xl bg-[#182168] hover:bg-[#1A499A] disabled:opacity-45 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2"
            >
              <Send size={14} />
              {submittingSwap ? 'Mengirim Pengajuan...' : 'Kirim Pengajuan Tukar Dinas'}
            </button>
          </form>

          {/* Permintaan Masuk (Peer Approval) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
            <h2 className="text-sm font-black text-[#182168] uppercase tracking-wider">
              Permintaan Masuk Menunggu Persetujuan Anda ({incomingPending.length})
            </h2>

            {incomingPending.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400 italic">
                Tidak ada permintaan tukar dinas yang menunggu persetujuan Anda.
              </div>
            ) : (
              <div className="space-y-3">
                {incomingPending.map((s) => (
                  <div
                    key={s.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-[#182168]">{s.requester_name}</span>
                      <span className="text-[10px] font-bold text-slate-400">
                        <Clock size={11} className="inline mr-1" />
                        Menunggu Anda
                      </span>
                    </div>
                    <p className="text-xs text-slate-700">
                      Menukar shift <strong>{s.requester_date} ({s.requester_shift_code})</strong>{' '}
                      dengan shift Anda <strong>{s.target_date} ({s.target_shift_code})</strong>.
                    </p>
                    {s.reason && (
                      <p className="text-[11px] text-slate-500 italic">"{s.reason}"</p>
                    )}
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handlePeerRespond(s.id, 'APPROVE')}
                        className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1"
                      >
                        <CheckCircle2 size={14} /> Setujui
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePeerRespond(s.id, 'REJECT')}
                        className="flex-1 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold inline-flex items-center justify-center gap-1"
                      >
                        <XCircle size={14} /> Tolak
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: RIWAYAT TUKAR DINAS */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-700">
              Riwayat & Status Pengajuan Tukar Dinas
            </h2>
          </div>
          <div className="divide-y divide-slate-100">
            {swaps.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400 italic">
                Belum ada riwayat tukar dinas.
              </div>
            ) : (
              swaps.map((s) => (
                <div key={s.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-black text-[#182168]">{s.requester_name}</span>
                      <span className="text-xs text-slate-400">↔</span>
                      <span className="text-xs font-black text-[#1A499A]">{s.target_name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          s.status === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-700'
                            : s.status.startsWith('PENDING')
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {s.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      {s.requester_date} ({s.requester_shift_code}) ↔ {s.target_date} ({s.target_shift_code})
                    </p>
                  </div>
                  {Number(s.requester_id) === Number(user?.id) &&
                    ['PENDING_PEER', 'PENDING_ADMIN'].includes(s.status) && (
                      <button
                        type="button"
                        onClick={() => handleCancelSwap(s.id)}
                        className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold"
                      >
                        Batalkan
                      </button>
                    )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
