import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  CheckCircle2,
  Archive,
  Printer,
  Plus,
  Lock,
  SlidersHorizontal,
  X,
  FileSignature,
  AlertCircle,
  Users,
  Trash2,
  Layers,
  FileSpreadsheet,
} from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { AdminFormPanel, AdminPageActions } from '@/components/admin/ui';
import { Badge, Button, LABEL_CLASS, SegmentedTabs, fieldClass } from '@/components/form';
import ScheduleImportModal from '../../components/admin/ScheduleImportModal';

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const DIVISION_LABELS = {
  MANAJEMEN: 'MANAJEMEN / QC',
  OBSERVASI: 'OBSERVASI',
  FORECAST: 'FORECAST',
  TEKNISI: 'TEKNISI',
  LAINNYA: 'LAINNYA / TUGAS KHUSUS',
};

const SWAP_STATUS = {
  PENDING_PEER: { label: 'Menunggu rekan', tone: 'info' },
  PENDING_ADMIN: { label: 'Menunggu admin', tone: 'warning' },
  APPROVED: { label: 'Disetujui', tone: 'success' },
  REJECTED_PEER: { label: 'Ditolak rekan', tone: 'danger' },
  REJECTED_ADMIN: { label: 'Ditolak admin', tone: 'danger' },
  CANCELLED: { label: 'Dibatalkan', tone: 'neutral' },
};

function getWitaMonthYear() {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
  }).format(now);
  const [y, m] = fmt.split('-').map(Number);
  return { month: m, year: y };
}

export default function AdminSchedules() {
  const { showToast } = useToast();
  const initial = useMemo(() => getWitaMonthYear(), []);

  const [month, setMonth] = useState(initial.month);
  const [year, setYear] = useState(initial.year);
  const [activeTab, setActiveTab] = useState(() => (new URLSearchParams(window.location.search).get('tab') === 'swaps' ? 'swaps' : 'matrix')); // 'matrix' | 'swaps' | 'archives'

  const [matrixData, setMatrixData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [archives, setArchives] = useState([]);
  const [swaps, setSwaps] = useState([]);

  // Horizontal drag selection & popover state
  const [dragState, setDragState] = useState(null); // { userId, startDay, endDay, anchorRect }
  const [selection, setSelection] = useState(null); // { userId, minDay, maxDay, anchorDay, anchorRect }
  const popoverRef = useRef(null);

  useEffect(() => {
    if (!dragState) return;
    const handleMouseUp = () => {
      const minDay = Math.min(dragState.startDay, dragState.endDay);
      const maxDay = Math.max(dragState.startDay, dragState.endDay);
      setSelection({
        userId: dragState.userId,
        minDay,
        maxDay,
        anchorDay: dragState.endDay,
        anchorRect: dragState.anchorRect,
      });
      setDragState(null);
    };
    window.addEventListener('mouseup', handleMouseUp);
    return () => window.removeEventListener('mouseup', handleMouseUp);
  }, [dragState]);

  useEffect(() => {
    if (!selection) return;
    const handleOutsideClick = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setSelection(null);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setSelection(null);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [selection]);

  // Range assign modal
  const [rangeModal, setRangeModal] = useState({
    open: false,
    user_id: '',
    start_date: '',
    end_date: '',
    shift_code: 'CUTI',
  });
  const [importModalOpen, setImportModalOpen] = useState(false);

  // Metadata / Signer modal
  const [metaModal, setMetaModal] = useState({
    open: false,
    head_name: '',
    head_nip: '',
    korbid_name: '',
    korbid_nip: '',
    sign_date: '',
  });

  // Team Leaders / Koorbid modal
  const [teamModal, setTeamModal] = useState({
    open: false,
    koorbid_id: '',
    ketua_obs_id: '',
    ketua_fct_id: '',
    ketua_tek_id: '',
    applyNow: true,
  });

  // Division assignment modal (per month, excludes Manajemen, Katim, Teknisi)
  const [divisionModal, setDivisionModal] = useState({
    open: false,
    items: [], // [{ user_id, display_name, division }]
  });

  const openDivisionModalFromRows = useCallback((rowsList) => {
    const eligible = (rowsList || []).filter((r) => {
      const isManajemen = r.division === 'MANAJEMEN';
      const isKatim = r.team_role && r.team_role !== 'NONE';
      const isTeknisi = (Array.isArray(r.roles) && r.roles.includes('teknisi')) || r.division === 'TEKNISI';
      return !isManajemen && !isKatim && !isTeknisi;
    });
    setDivisionModal({
      open: true,
      items: eligible.map((r) => ({
        user_id: r.user_id,
        display_name: r.display_name,
        division: r.division || 'FORECAST',
      })),
    });
  }, []);

  // Muat ulang setelah aksi: matriks lama tetap tampil sampai data baru datang (posisi gulir tetap).
  const loadMatrix = useCallback(async (m = month, y = year) => {
    try {
      const res = await api.getMonthlySchedule(m, y);
      setMatrixData(res);
    } catch (err) {
      showToast(err.message || 'Gagal memuat matriks jadwal', 'error');
    } finally {
      setLoading(false);
    }
  }, [month, year, showToast]);

  const loadArchivesAndSwaps = useCallback(async () => {
    try {
      const [archRes, swapRes] = await Promise.all([
        api.getScheduleArchives(),
        api.getShiftSwaps(),
      ]);
      setArchives(archRes || []);
      setSwaps(swapRes || []);
    } catch {
      // ignore secondary errors
    }
  }, []);

  useEffect(() => {
    setLoading(true); // ganti bulan: jangan tampilkan matriks bulan sebelumnya
    loadMatrix(month, year);
  }, [month, year, loadMatrix]);

  useEffect(() => {
    loadArchivesAndSwaps();
  }, [loadArchivesAndSwaps]);

  const schedule = matrixData?.schedule;
  const isArchived = schedule?.status === 'ARCHIVED';
  const shiftCodes = matrixData?.shiftCodes || [];
  const shiftCodeMap = useMemo(() => {
    const m = new Map();
    shiftCodes.forEach((c) => m.set(c.code, c));
    return m;
  }, [shiftCodes]);

  const dayHeaders = useMemo(() => {
    const days = matrixData?.daysInMonth || new Date(year, month, 0).getDate();
    const list = [];
    for (let d = 1; d <= days; d++) {
      const dt = new Date(Date.UTC(year, month - 1, d));
      const dow = dt.getUTCDay();
      list.push({
        day: d,
        dateStr: `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        isWeekend: dow === 0 || dow === 6,
      });
    }
    return list;
  }, [matrixData?.daysInMonth, month, year]);

  const groupedRows = useMemo(() => {
    const rows = matrixData?.rows || [];
    const order = ['MANAJEMEN', 'OBSERVASI', 'FORECAST', 'TEKNISI', 'LAINNYA'];
    return order
      .map((div) => ({
        division: div,
        label: DIVISION_LABELS[div],
        rows: rows.filter((r) => (r.division || 'FORECAST') === div),
      }))
      .filter((g) => g.rows.length > 0);
  }, [matrixData?.rows]);

  const pendingAdminSwaps = useMemo(
    () => swaps.filter((s) => s.status === 'PENDING_ADMIN'),
    [swaps]
  );

  const handleCreateDraft = async () => {
    try {
      const res = await api.createMonthlySchedule(month, year);
      setMatrixData(res);
      showToast(`Draft jadwal ${MONTH_NAMES[month - 1]} ${year} dibuat. Silakan atur pembagian divisi.`, 'success');
      loadArchivesAndSwaps();
      openDivisionModalFromRows(res?.rows);
    } catch (err) {
      showToast(err.message || 'Gagal membuat draft jadwal', 'error');
    }
  };

  const handleDeleteDraft = async () => {
    if (!schedule || schedule.status !== 'DRAFT') return;
    if (!window.confirm(`Hapus draft jadwal ${MONTH_NAMES[month - 1]} ${year}? Semua isian draft bulan ini akan dihapus permanen.`)) {
      return;
    }
    try {
      await api.deleteMonthlySchedule(schedule.id);
      showToast(`Draft jadwal ${MONTH_NAMES[month - 1]} ${year} dihapus.`, 'success');
      loadMatrix(month, year);
      loadArchivesAndSwaps();
    } catch (err) {
      showToast(err.message || 'Gagal menghapus draft', 'error');
    }
  };

  const handleSaveDivisions = async (e) => {
    e.preventDefault();
    if (!schedule || isArchived) return;
    try {
      await api.updateScheduleDivisions(
        schedule.id,
        divisionModal.items.map((it) => ({ user_id: it.user_id, division: it.division }))
      );
      showToast('Pembagian divisi bulan ini disimpan!', 'success');
      setDivisionModal({ open: false, items: [] });
      loadMatrix(month, year);
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan pembagian divisi', 'error');
    }
  };

  // Hitung ulang total hari/jam: sel 2 shift = 1 hari, jam dijumlahkan (sama dengan server).
  const computeTotals = (cells, cells2) => {
    let totalDays = 0;
    let totalHours = 0;
    Object.entries(cells).forEach(([dStr, c]) => {
      const sc = shiftCodeMap.get(c);
      const sc2 = cells2?.[dStr] ? shiftCodeMap.get(cells2[dStr]) : null;
      if (!sc && !sc2) return;
      if (sc?.counts_as_workday || sc2?.counts_as_workday) totalDays += 1;
      totalHours += Number(sc?.duration_hours || 0) + Number(sc2?.duration_hours || 0);
    });
    return { total_days: totalDays, total_hours: Math.round(totalHours * 10) / 10 };
  };

  const handleApplySelectionCode = async (code) => {
    if (!schedule || isArchived || !selection) return;
    const { userId, minDay, maxDay } = selection;
    setSelection(null);

    const startDate = `${year}-${String(month).padStart(2, '0')}-${String(minDay).padStart(2, '0')}`;
    const endDate = `${year}-${String(month).padStart(2, '0')}-${String(maxDay).padStart(2, '0')}`;
    const primaryIsWorkday = !!shiftCodeMap.get(code)?.counts_as_workday;

    // Optimistic local update + recalc
    setMatrixData((prev) => {
      if (!prev) return prev;
      const nextRows = prev.rows.map((r) => {
        if (r.user_id !== userId) return r;
        const nextCells = { ...r.cells };
        const nextCells2 = { ...(r.cells2 || {}) };
        for (let d = minDay; d <= maxDay; d++) {
          const dStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          if (code) nextCells[dStr] = code;
          else delete nextCells[dStr];
          // Shift ke-2 hilang bila sel dikosongkan, diganti non-dinas, atau sama dengan shift utama baru
          if (!code || !primaryIsWorkday || nextCells2[dStr] === code) delete nextCells2[dStr];
        }
        return { ...r, cells: nextCells, cells2: nextCells2, ...computeTotals(nextCells, nextCells2) };
      });
      return { ...prev, rows: nextRows };
    });

    try {
      if (minDay === maxDay || !code) {
        for (let d = minDay; d <= maxDay; d++) {
          const dStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          await api.updateScheduleCell(schedule.id, {
            user_id: userId,
            duty_date: dStr,
            shift_code: code || null,
          });
        }
      } else {
        await api.updateScheduleRange(schedule.id, {
          user_id: userId,
          start_date: startDate,
          end_date: endDate,
          shift_code: code,
        });
      }
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan perubahan jadwal', 'error');
      loadMatrix(month, year);
    }
  };

  // Shift ke-2 pada sel terpilih (hanya sel yang shift utamanya shift dinas).
  const handleApplySecondCode = async (code2) => {
    if (!schedule || isArchived || !selection) return;
    const { userId, minDay, maxDay } = selection;
    setSelection(null);
    const row = matrixData?.rows.find((r) => r.user_id === userId);
    if (!row) return;

    const targets = [];
    let skipped = 0;
    for (let d = minDay; d <= maxDay; d++) {
      const dStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const primary = row.cells[dStr];
      if (!code2) {
        if (row.cells2?.[dStr]) targets.push(dStr);
        continue;
      }
      if (!primary || !shiftCodeMap.get(primary)?.counts_as_workday || primary === code2) {
        skipped++;
        continue;
      }
      targets.push(dStr);
    }
    if (skipped > 0) {
      showToast(`${skipped} sel dilewati: isi shift utama (shift dinas, berbeda kode) terlebih dahulu.`, 'info');
    }
    if (targets.length === 0) return;

    setMatrixData((prev) => {
      if (!prev) return prev;
      const nextRows = prev.rows.map((r) => {
        if (r.user_id !== userId) return r;
        const nextCells2 = { ...(r.cells2 || {}) };
        targets.forEach((dStr) => {
          if (code2) nextCells2[dStr] = code2;
          else delete nextCells2[dStr];
        });
        return { ...r, cells2: nextCells2, ...computeTotals(r.cells, nextCells2) };
      });
      return { ...prev, rows: nextRows };
    });

    try {
      for (const dStr of targets) {
        await api.updateScheduleCell(schedule.id, { user_id: userId, duty_date: dStr, shift_code_2: code2 || null });
      }
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan shift ke-2', 'error');
      loadMatrix(month, year);
    }
  };

  const handleChangeUserDivision = async (userId, nextDivision) => {
    if (!schedule || isArchived) return;
    setMatrixData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        rows: prev.rows.map((r) => (r.user_id === userId ? { ...r, division: nextDivision } : r)),
      };
    });
    try {
      await api.updateScheduleUserDivision(schedule.id, {
        user_id: userId,
        division: nextDivision,
      });
      showToast('Divisi pegawai pada bulan ini diperbarui', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal mengubah divisi', 'error');
      loadMatrix(month, year);
    }
  };

  const handleRangeSubmit = async (e) => {
    e.preventDefault();
    if (!schedule) return;
    try {
      await api.updateScheduleRange(schedule.id, {
        user_id: Number(rangeModal.user_id),
        start_date: rangeModal.start_date,
        end_date: rangeModal.end_date,
        shift_code: rangeModal.shift_code,
      });
      showToast('Rentang tanggal berhasil diperbarui', 'success');
      setRangeModal((prev) => ({ ...prev, open: false }));
      loadMatrix(month, year);
    } catch (err) {
      showToast(err.message || 'Gagal memperbarui rentang tanggal', 'error');
    }
  };

  const handlePublish = async () => {
    if (!schedule) return;
    try {
      await api.publishMonthlySchedule(schedule.id);
      showToast('Jadwal berhasil dipublikasikan ke akun pegawai!', 'success');
      loadMatrix(month, year);
      loadArchivesAndSwaps();
    } catch (err) {
      showToast(err.message || 'Gagal mempublikasikan jadwal', 'error');
    }
  };

  const handleArchive = async () => {
    if (!schedule) return;
    try {
      await api.archiveMonthlySchedule(schedule.id);
      showToast('Jadwal berhasil diarsipkan (read-only).', 'success');
      loadMatrix(month, year);
      loadArchivesAndSwaps();
    } catch (err) {
      showToast(err.message || 'Gagal mengarsipkan jadwal', 'error');
    }
  };

  const handleSaveMetadata = async (e) => {
    e.preventDefault();
    if (!schedule) return;
    try {
      await api.updateScheduleMetadata(schedule.id, {
        head_name: metaModal.head_name,
        head_nip: metaModal.head_nip,
        korbid_name: metaModal.korbid_name,
        korbid_nip: metaModal.korbid_nip,
        sign_date: metaModal.sign_date,
      });
      showToast('Metadata penandatangan diperbarui', 'success');
      setMetaModal((prev) => ({ ...prev, open: false }));
      loadMatrix(month, year);
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan metadata', 'error');
    }
  };

  const handleSaveTeamLeaders = async (e) => {
    e.preventDefault();
    try {
      await api.updateTeamLeaders({
        koorbid_id: teamModal.koorbid_id ? Number(teamModal.koorbid_id) : null,
        ketua_obs_id: teamModal.ketua_obs_id ? Number(teamModal.ketua_obs_id) : null,
        ketua_fct_id: teamModal.ketua_fct_id ? Number(teamModal.ketua_fct_id) : null,
        ketua_tek_id: teamModal.ketua_tek_id ? Number(teamModal.ketua_tek_id) : null,
      });
      if (teamModal.applyNow && schedule && !isArchived) {
        await api.applyTeamDefaults(schedule.id, true);
      }
      showToast('Ketua Tim & Koorbid diperbarui (Senin–Jumat)', 'success');
      setTeamModal((p) => ({ ...p, open: false }));
      loadMatrix(month, year);
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan Ketua Tim & Koorbid', 'error');
    }
  };

  const handleAdminSwapAction = async (swapId, action) => {
    try {
      await api.respondShiftSwapAdmin(swapId, action);
      showToast(
        action === 'APPROVE'
          ? 'Tukar dinas disetujui! Jadwal & jam dinas diperbarui otomatis.'
          : 'Pengajuan tukar dinas ditolak.',
        'success'
      );
      loadArchivesAndSwaps();
      loadMatrix(month, year);
    } catch (err) {
      showToast(err.message || 'Gagal memproses pengajuan tukar dinas', 'error');
    }
  };

  const statusBadge = (status) => {
    if (status === 'PUBLISHED') return <Badge tone="success">Terbit</Badge>;
    if (status === 'ARCHIVED') return <Badge icon="fas fa-lock">Arsip (terkunci)</Badge>;
    return <Badge tone="warning">Draft</Badge>;
  };

  return (
    <div className="space-y-5">
      <AdminPageActions>
        <SegmentedTabs
          size="sm"
          value={activeTab}
          onChange={setActiveTab}
          items={[
            { id: 'matrix', label: 'Editor Matriks' },
            {
              id: 'swaps',
              label: pendingAdminSwaps.length > 0 ? `Tukar Dinas (${pendingAdminSwaps.length})` : 'Tukar Dinas',
              dot: pendingAdminSwaps.length > 0 ? '#FAC016' : undefined,
            },
            { id: 'archives', label: `Arsip Bulanan (${archives.length})` },
          ]}
        />
      </AdminPageActions>

      {/* TAB 1: MATRIX EDITOR */}
      {activeTab === 'matrix' && (
        <div className="space-y-4">
          {/* Controls Toolbar */}
          <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                aria-label="Bulan"
                className={fieldClass({ size: 'sm', className: '!w-36' })}
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={idx + 1} value={idx + 1}>
                    {name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                value={year}
                min={2024}
                max={2035}
                onChange={(e) => setYear(Number(e.target.value))}
                aria-label="Tahun"
                className={fieldClass({ size: 'sm', className: '!w-24' })}
              />
              {schedule && statusBadge(schedule.status)}
            </div>

            {schedule ? (
              <div className="flex flex-wrap items-center gap-2">
                {!isArchived && (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={FileSpreadsheet}
                      onClick={() => setImportModalOpen(true)}
                    >
                      Import
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={SlidersHorizontal}
                      onClick={() => {
                        const firstUser = matrixData?.rows?.[0]?.user_id || '';
                        const defaultStart = `${year}-${String(month).padStart(2, '0')}-01`;
                        setRangeModal({
                          open: true,
                          user_id: String(firstUser),
                          start_date: defaultStart,
                          end_date: defaultStart,
                          shift_code: 'CUTI',
                        });
                      }}
                    >
                      Isi Rentang
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={Layers}
                      onClick={() => openDivisionModalFromRows(matrixData?.rows)}
                    >
                      Divisi
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={Users}
                      onClick={() => {
                        const rows = matrixData?.rows || [];
                        setTeamModal({
                          open: true,
                          koorbid_id: String(rows.find((r) => r.team_role === 'KOORBID')?.user_id || ''),
                          ketua_obs_id: String(rows.find((r) => r.team_role === 'KETUA_TIM_OBS')?.user_id || ''),
                          ketua_fct_id: String(rows.find((r) => r.team_role === 'KETUA_TIM_FCT')?.user_id || ''),
                          ketua_tek_id: String(rows.find((r) => r.team_role === 'KETUA_TIM_TEKNISI')?.user_id || ''),
                          applyNow: true,
                        });
                      }}
                    >
                      Ketua Tim
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={FileSignature}
                      onClick={() =>
                        setMetaModal({
                          open: true,
                          head_name: schedule.head_name || '',
                          head_nip: schedule.head_nip || '',
                          korbid_name: schedule.korbid_name || '',
                          korbid_nip: schedule.korbid_nip || '',
                          sign_date: schedule.sign_date || '',
                        })
                      }
                    >
                      Penanda Tangan
                    </Button>
                  </>
                )}

                {schedule.status === 'DRAFT' && (
                  <>
                    <Button
                      variant="success"
                      size="sm"
                      icon={CheckCircle2}
                      onClick={handlePublish}
                    >
                      Publikasikan
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      icon={Trash2}
                      onClick={handleDeleteDraft}
                    >
                      Hapus Draft
                    </Button>
                  </>
                )}

                {schedule.status === 'PUBLISHED' && (
                  <Button
                    variant="navy"
                    size="sm"
                    icon={Archive}
                    onClick={handleArchive}
                  >
                    Arsipkan
                  </Button>
                )}

                <a
                  href={api.getSchedulePdfUrl(schedule.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1A499A] hover:bg-[#182168] text-white text-xs font-bold shadow-sm"
                >
                  <Printer size={14} /> Cetak / PDF Resmi
                </a>
              </div>
            ) : (
              !loading && (
                <Button
                  variant="primary"
                  size="sm"
                  icon={Plus}
                  onClick={handleCreateDraft}
                >
                  Buat Draft {MONTH_NAMES[month - 1]} {year}
                </Button>
              )
            )}
          </div>

          {isArchived && (
            <div className="bg-slate-100 border border-slate-300 rounded-xl px-4 py-2.5 flex items-center gap-2 text-xs font-semibold text-slate-700">
              <Lock size={15} className="text-slate-600 shrink-0" />
              Jadwal bulan ini sudah diarsipkan dan tidak bisa diubah.
            </div>
          )}

          {/* Matrix Table */}
          {loading ? (
            <div className="bg-white rounded-2xl border border-[#E6E7E8] p-12 text-center text-slate-500 text-sm font-semibold">
              Memuat matriks jadwal...
            </div>
          ) : !schedule ? (
            <div className="bg-white rounded-2xl border border-[#E6E7E8] p-12 text-center space-y-3">
              <AlertCircle size={32} className="mx-auto text-slate-300" />
              <p className="text-sm font-bold text-slate-600">
                Jadwal untuk {MONTH_NAMES[month - 1]} {year} belum dibuat.
              </p>
              <p className="text-xs text-slate-500">
                Tekan Buat Draft di atas untuk mulai menyusun jadwal.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700">
                      <th className="sticky left-0 z-20 bg-slate-100 border border-slate-300 px-2 py-2 w-8 text-center font-semibold">
                        No
                      </th>
                      <th className="sticky left-8 z-20 bg-slate-100 border border-slate-300 px-3 py-2 min-w-[200px] text-left font-semibold">
                        Nama pegawai
                      </th>
                      {dayHeaders.map((dh) => (
                        <th
                          key={dh.dateStr}
                          className={`border border-slate-300 px-1 py-2 min-w-[38px] text-center font-semibold ${
                            dh.isWeekend ? 'bg-[#DD101A] text-white' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {dh.day}
                        </th>
                      ))}
                      <th className="border border-slate-300 px-2 py-2 min-w-[60px] text-center font-semibold bg-[#F5F7FA]">
                        Hari
                      </th>
                      <th className="border border-slate-300 px-2 py-2 min-w-[60px] text-center font-semibold bg-[#F5F7FA]">
                        Jam
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      let seq = 1;
                      return groupedRows.map((group) => (
                        <React.Fragment key={group.division}>
                          <tr
                            className={
                              group.division === 'FORECAST'
                                ? 'bg-[#F36821] text-white'
                                : 'bg-slate-200 text-slate-800'
                            }
                          >
                            <td
                              colSpan={dayHeaders.length + 4}
                              className="border border-slate-300 px-3 py-1.5 text-[10px] font-semibold "
                            >
                              {group.label}
                            </td>
                          </tr>
                          {group.rows.map((row) => {
                            const rowNo = group.division === 'MANAJEMEN' ? '' : seq++;
                            return (
                              <tr key={row.user_id} className="hover:bg-[#4D99D3]/25">
                                <td className="sticky left-0 z-10 bg-white border border-slate-300 px-2 py-1.5 text-center font-bold text-slate-600">
                                  {rowNo}
                                </td>
                                <td className="sticky left-8 z-10 bg-white border border-slate-300 px-3 py-1.5 font-['Nunito',sans-serif] font-semibold text-[12px] tracking-[0.01em] text-slate-700 whitespace-nowrap">
                                  <span>{row.display_name}</span>
                                  {row.team_role === 'KOORBID' && (
                                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-800 text-white text-[11px] font-semibold">
                                      Koorbid (P)
                                    </span>
                                  )}
                                  {row.team_role === 'KETUA_TIM_OBS' && (
                                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#8DC341]/20 text-[#3f7a2c] text-[11px] font-semibold">
                                      Ka.Tim Obs (O*)
                                    </span>
                                  )}
                                  {row.team_role === 'KETUA_TIM_FCT' && (
                                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#4D99D3]/15 text-[#1A499A] text-[11px] font-semibold">
                                      Ka.Tim Fct (F*)
                                    </span>
                                  )}
                                  {row.team_role === 'KETUA_TIM_TEKNISI' && (
                                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#F36821]/15 text-[#a8410c] text-[11px] font-semibold">
                                      Ka.Tim Teknisi
                                    </span>
                                  )}
                                </td>
                                {dayHeaders.map((dh) => {
                                  const code = row.cells[dh.dateStr] || '';
                                  const sc = shiftCodeMap.get(code);
                                  const code2 = row.cells2?.[dh.dateStr] || '';
                                  const sc2 = code2 ? shiftCodeMap.get(code2) : null;
                                  // Sel 2 shift: urut jam mulai, latar dibelah 2 warna
                                  const pair = code2
                                    ? [[code, sc], [code2, sc2]].sort((a, b) =>
                                        String(a[1]?.start_time || '99').localeCompare(String(b[1]?.start_time || '99'))
                                      )
                                    : null;

                                  const isInDrag =
                                    dragState?.userId === row.user_id &&
                                    dh.day >= Math.min(dragState.startDay, dragState.endDay) &&
                                    dh.day <= Math.max(dragState.startDay, dragState.endDay);

                                  const isInSelection =
                                    selection?.userId === row.user_id &&
                                    dh.day >= selection.minDay &&
                                    dh.day <= selection.maxDay;

                                  return (
                                    <td
                                      key={dh.dateStr}
                                      onMouseDown={(e) => {
                                        if (isArchived || e.button !== 0) return;
                                        e.preventDefault();
                                        const rect = e.currentTarget.getBoundingClientRect();
                                        setSelection(null);
                                        setDragState({
                                          userId: row.user_id,
                                          startDay: dh.day,
                                          endDay: dh.day,
                                          anchorRect: {
                                            left: rect.left,
                                            top: rect.top,
                                            bottom: rect.bottom,
                                          },
                                        });
                                      }}
                                      onMouseEnter={(e) => {
                                        if (!dragState || dragState.userId !== row.user_id) return;
                                        const rect = e.currentTarget.getBoundingClientRect();
                                        setDragState((prev) =>
                                          prev
                                            ? {
                                                ...prev,
                                                endDay: dh.day,
                                                anchorRect: {
                                                  left: rect.left,
                                                  top: rect.top,
                                                  bottom: rect.bottom,
                                                },
                                              }
                                            : null
                                        );
                                      }}
                                      style={
                                        pair
                                          ? {
                                              background: `linear-gradient(135deg, ${pair[0][1]?.color_hex || '#fff'} 50%, ${pair[1][1]?.color_hex || '#fff'} 50%)`,
                                              color: '#0f172a',
                                            }
                                          : {
                                              backgroundColor: sc ? sc.color_hex : '#ffffff',
                                              color: sc ? sc.text_color_hex : '#64748b',
                                            }
                                      }
                                      className={`relative border border-slate-300 p-0 text-center font-semibold select-none ${
                                        isArchived
                                          ? 'cursor-default'
                                          : 'cursor-pointer hover:ring-2 hover:ring-inset hover:ring-[#182168]'
                                      } ${
                                        isInDrag || isInSelection
                                          ? 'ring-2 ring-inset ring-[#182168] brightness-95'
                                          : ''
                                      }`}
                                      title={
                                        pair
                                          ? pair.map(([c, m]) => `${c}: ${m?.name || ''}`).join('\n')
                                          : sc ? `${sc.code}: ${sc.name}` : 'Klik atau drag mendatar untuk isi shift'
                                      }
                                    >
                                      {pair ? (
                                        <div className="py-0.5 px-0.5 text-[9px] leading-[1.05]">
                                          {pair[0][0]}/<br />{pair[1][0]}
                                        </div>
                                      ) : (
                                        <div className="py-1.5 px-0.5 text-[10px] leading-none">
                                          {code || '·'}
                                        </div>
                                      )}
                                    </td>
                                  );
                                })}
                                <td className="border border-slate-300 px-2 py-1.5 text-center font-semibold bg-[#F5F7FA] text-slate-800">
                                  {row.total_days}
                                </td>
                                <td className="border border-slate-300 px-2 py-1.5 text-center font-semibold bg-[#F5F7FA] text-[#1A499A]">
                                  {row.total_hours}
                                </td>
                              </tr>
                            );
                          })}
                        </React.Fragment>
                      ));
                    })()}
                  </tbody>
                </table>
              </div>

              {/* Legend */}
              <div className="p-4 bg-[#F5F7FA] border-t border-[#E6E7E8]">
                <h3 className="text-xs font-semibold text-slate-700 mb-2.5">
                  Keterangan Kode Shift (WITA)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                  {shiftCodes.map((sc) => (
                    <div key={sc.code} className="flex items-center gap-2 text-xs">
                      <span
                        style={{ backgroundColor: sc.color_hex, color: sc.text_color_hex }}
                        className="px-2 py-0.5 rounded border border-slate-300 font-semibold min-w-[46px] text-center shrink-0"
                      >
                        {sc.code}
                      </span>
                      <span className="text-slate-600 truncate" title={sc.name}>
                        {sc.start_time && sc.end_time
                          ? `${sc.start_time.slice(0, 5)}–${sc.end_time.slice(0, 5)} (${sc.duration_hours}j) · `
                          : ''}
                        {sc.name}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ADMIN SHIFT SWAP APPROVALS */}
      {activeTab === 'swaps' && (
        <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E6E7E8] flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-700">
              Daftar Pengajuan Tukar Dinas
            </h2>
            <span className="text-xs font-semibold text-slate-500">
              Total {swaps.length} pengajuan
            </span>
          </div>
          <div className="divide-y divide-[#E6E7E8]">
            {swaps.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500 italic">
                Belum ada pengajuan tukar dinas.
              </div>
            ) : (
              swaps.map((s) => (
                <div key={s.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-[#182168]">{s.requester_name}</span>
                      <span className="text-xs text-slate-500">↔</span>
                      <span className="text-xs font-semibold text-[#1A499A]">{s.target_name}</span>
                      <Badge tone={SWAP_STATUS[s.status]?.tone || 'danger'}>{SWAP_STATUS[s.status]?.label || s.status}</Badge>
                    </div>
                    <p className="text-xs text-slate-600">
                      Tukar <strong>{s.requester_date} ({s.requester_shift_code})</strong> dengan{' '}
                      <strong>{s.target_date} ({s.target_shift_code})</strong>
                    </p>
                    {s.reason && (
                      <p className="text-xs text-slate-500 italic">Alasan: "{s.reason}"</p>
                    )}
                  </div>
                  {s.status === 'PENDING_ADMIN' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        variant="success"
                        size="sm"
                        onClick={() => handleAdminSwapAction(s.id, 'APPROVE')}
                      >
                        Setujui & Tukar Jadwal
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => handleAdminSwapAction(s.id, 'REJECT')}
                      >
                        Tolak
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: ARCHIVES */}
      {activeTab === 'archives' && (
        <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E6E7E8]">
            <h2 className="text-xs font-semibold text-slate-700">
              Riwayat Jadwal & Arsip Bulanan
            </h2>
          </div>
          <div className="divide-y divide-[#E6E7E8]">
            {archives.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500 italic">
                Belum ada riwayat jadwal bulanan.
              </div>
            ) : (
              archives.map((a) => (
                <div key={a.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm font-semibold text-[#182168]">
                        {MONTH_NAMES[a.month - 1]} {a.year}
                      </span>
                      {statusBadge(a.status)}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Kepala: {a.head_name || '-'} · Korbid: {a.korbid_name || '-'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMonth(a.month);
                        setYear(a.year);
                        setActiveTab('matrix');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                    >
                      Buka Matriks
                    </button>
                    <a
                      href={api.getSchedulePdfUrl(a.id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#1A499A] hover:bg-[#182168] text-white text-xs font-bold"
                    >
                      <Printer size={13} /> PDF Resmi
                    </a>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* RANGE MODAL */}
      {rangeModal.open && (
        <AdminFormPanel
          title="Isi Rentang Tanggal"
          onClose={() => setRangeModal((p) => ({ ...p, open: false }))}
          onSubmit={handleRangeSubmit}
          submitLabel="Terapkan"
        >
          <div className="space-y-4 text-sm">
            <div>
              <label className={LABEL_CLASS}>Pegawai</label>
              <select
                required
                value={rangeModal.user_id}
                onChange={(e) => setRangeModal((p) => ({ ...p, user_id: e.target.value }))}
                className={fieldClass()}
              >
                {(matrixData?.rows || []).map((r) => (
                  <option key={r.user_id} value={r.user_id}>
                    {r.display_name} ({r.division})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={LABEL_CLASS}>Tanggal Mulai</label>
                <input
                  type="date"
                  required
                  value={rangeModal.start_date}
                  onChange={(e) => setRangeModal((p) => ({ ...p, start_date: e.target.value }))}
                  className={fieldClass()}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Tanggal Selesai</label>
                <input
                  type="date"
                  required
                  value={rangeModal.end_date}
                  onChange={(e) => setRangeModal((p) => ({ ...p, end_date: e.target.value }))}
                  className={fieldClass()}
                />
              </div>
            </div>
            <div>
              <label className={LABEL_CLASS}>Kode Shift / Status</label>
              <select
                required
                value={rangeModal.shift_code}
                onChange={(e) => setRangeModal((p) => ({ ...p, shift_code: e.target.value }))}
                className={fieldClass()}
              >
                {shiftCodes.map((sc) => (
                  <option key={sc.code} value={sc.code}>
                    {sc.code} — {sc.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </AdminFormPanel>
      )}

      {/* METADATA MODAL */}
      {metaModal.open && (
        <AdminFormPanel
          title="Penanda Tangan PDF"
          onClose={() => setMetaModal((p) => ({ ...p, open: false }))}
          onSubmit={handleSaveMetadata}
          submitLabel="Simpan"
        >
          <div className="space-y-4 text-sm">
            <div>
              <label className={LABEL_CLASS}>Nama Kepala Stasiun</label>
              <input
                type="text"
                value={metaModal.head_name}
                onChange={(e) => setMetaModal((p) => ({ ...p, head_name: e.target.value }))}
                className={fieldClass()}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>NIP Kepala Stasiun</label>
              <input
                type="text"
                value={metaModal.head_nip}
                onChange={(e) => setMetaModal((p) => ({ ...p, head_nip: e.target.value }))}
                className={fieldClass()}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Nama Korbid Obs+Info</label>
              <input
                type="text"
                value={metaModal.korbid_name}
                onChange={(e) => setMetaModal((p) => ({ ...p, korbid_name: e.target.value }))}
                className={fieldClass()}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>NIP Korbid</label>
              <input
                type="text"
                value={metaModal.korbid_nip}
                onChange={(e) => setMetaModal((p) => ({ ...p, korbid_nip: e.target.value }))}
                className={fieldClass()}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Tanggal Penetapan</label>
              <input
                type="date"
                value={metaModal.sign_date}
                onChange={(e) => setMetaModal((p) => ({ ...p, sign_date: e.target.value }))}
                className={fieldClass()}
              />
            </div>
          </div>
        </AdminFormPanel>
      )}
      {/* TEAM LEADERS / KOORBID MODAL */}
      {teamModal.open && (
        <AdminFormPanel
          title="Koorbid & Ketua Tim"
          onClose={() => setTeamModal((p) => ({ ...p, open: false }))}
          onSubmit={handleSaveTeamLeaders}
          submitLabel="Simpan"
        >
          <p className="text-xs text-slate-500">
            Shift default Senin–Jumat (Sabtu–Minggu Libur): Koorbid = <strong>P</strong>, Ketua Tim Observer = <strong>O*</strong>, Ketua Tim Forecaster = <strong>F*</strong>.
          </p>
          <div className="space-y-4 text-sm">
            <div>
              <label className={LABEL_CLASS}>Koorbid (Dinas P)</label>
              <select
                value={teamModal.koorbid_id}
                onChange={(e) => setTeamModal((p) => ({ ...p, koorbid_id: e.target.value }))}
                className={fieldClass()}
              >
                <option value="">-- Tidak ada --</option>
                {(matrixData?.rows || []).map((r) => (
                  <option key={r.user_id} value={r.user_id}>{r.display_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Ketua Tim Observer (Dinas O*)</label>
              <select
                value={teamModal.ketua_obs_id}
                onChange={(e) => setTeamModal((p) => ({ ...p, ketua_obs_id: e.target.value }))}
                className={fieldClass()}
              >
                <option value="">-- Tidak ada --</option>
                {(matrixData?.rows || []).map((r) => (
                  <option key={r.user_id} value={r.user_id}>{r.display_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Ketua Tim Forecaster (Dinas F*)</label>
              <select
                value={teamModal.ketua_fct_id}
                onChange={(e) => setTeamModal((p) => ({ ...p, ketua_fct_id: e.target.value }))}
                className={fieldClass()}
              >
                <option value="">-- Tidak ada --</option>
                {(matrixData?.rows || []).map((r) => (
                  <option key={r.user_id} value={r.user_id}>{r.display_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Ketua Tim Teknisi (Tanpa Shift Default)</label>
              <select
                value={teamModal.ketua_tek_id}
                onChange={(e) => setTeamModal((p) => ({ ...p, ketua_tek_id: e.target.value }))}
                className={fieldClass()}
              >
                <option value="">-- Tidak ada --</option>
                {(matrixData?.rows || []).map((r) => (
                  <option key={r.user_id} value={r.user_id}>{r.display_name}</option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 pt-1 font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={teamModal.applyNow}
                onChange={(e) => setTeamModal((p) => ({ ...p, applyNow: e.target.checked }))}
                className="rounded text-[#1A499A]"
              />
              <span>Terapkan shift Senin–Jumat ke bulan aktif sekarang</span>
            </label>
          </div>
        </AdminFormPanel>
      )}

      {/* DIVISION ASSIGNMENT MODAL */}
      {divisionModal.open && (
        <AdminFormPanel
          title={`Pembagian Divisi ${MONTH_NAMES[month - 1]} ${year}`}
          onClose={() => setDivisionModal({ open: false, items: [] })}
          onSubmit={handleSaveDivisions}
          submitLabel="Simpan"
        >
          <p className="text-xs text-slate-500">
            Atur pembagian divisi untuk bulan ini (kecuali Manajemen/Koorbid, Ketua Tim, dan Teknisi).
          </p>
          <div className="divide-y divide-[#E6E7E8] border border-[#E6E7E8] rounded-xl">
            {divisionModal.items.map((item, idx) => (
              <div key={item.user_id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                <span className="font-bold text-slate-700 truncate">{item.display_name}</span>
                <select
                  value={item.division}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setDivisionModal((prev) => ({
                      ...prev,
                      items: prev.items.map((it, i) => (i === idx ? { ...it, division: nextVal } : it)),
                    }));
                  }}
                  aria-label={`Divisi ${item.display_name}`}
                    className={fieldClass({ size: 'sm', className: '!w-36' })}
                >
                  <option value="OBSERVASI">OBSERVASI</option>
                  <option value="FORECAST">FORECAST</option>
                  <option value="LAINNYA">LAINNYA</option>
                </select>
              </div>
            ))}
          </div>
        </AdminFormPanel>
      )}
      {/* FLOATING SHIFT PICKER POPOVER (FIXED ABOVE TABLE) */}
      {selection?.anchorRect && (
        <div
          ref={popoverRef}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            zIndex: 9999,
            left: Math.max(12, Math.min(selection.anchorRect.left, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 240)),
            top:
              selection.anchorRect.bottom + 260 > (typeof window !== 'undefined' ? window.innerHeight : 800)
                ? Math.max(12, selection.anchorRect.top - 250)
                : selection.anchorRect.bottom + 4,
          }}
          className="w-56 bg-white border border-slate-300 rounded-xl shadow-2xl p-2 text-left"
        >
          <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-[#E6E7E8]">
            <span className="text-xs font-semibold text-[#182168]">
              {selection.minDay === selection.maxDay
                ? `Pilih Shift (Tgl ${selection.minDay})`
                : `Pilih Shift (Tgl ${selection.minDay}–${selection.maxDay})`}
            </span>
            <button
              type="button"
              onClick={() => setSelection(null)}
              className="text-slate-500 hover:text-slate-700"
            >
              <X size={12} />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1 mb-1.5 p-0.5 rounded-lg bg-slate-100">
            {[
              { second: false, label: 'Shift utama' },
              { second: true, label: '+ Shift ke-2' },
            ].map((t) => (
              <button
                key={t.label}
                type="button"
                onClick={() => setSelection((p) => (p ? { ...p, second: t.second } : p))}
                className={`py-1 rounded-md text-xs font-semibold ${
                  !!selection.second === t.second ? 'bg-white text-[#182168] shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-1 max-h-56 overflow-y-auto">
            {(selection.second ? shiftCodes.filter((c) => c.counts_as_workday) : shiftCodes).map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => (selection.second ? handleApplySecondCode(opt.code) : handleApplySelectionCode(opt.code))}
                style={{
                  backgroundColor: opt.color_hex,
                  color: opt.text_color_hex,
                }}
                className="px-1.5 py-1 rounded border border-slate-300 text-xs font-semibold hover:opacity-85 truncate"
                title={opt.name}
              >
                {opt.code}
              </button>
            ))}
          </div>
          {selection.second ? (
            <button
              type="button"
              onClick={() => handleApplySecondCode(null)}
              className="mt-1.5 w-full py-1 rounded bg-[#DD101A]/10 text-[#DD101A] text-xs font-bold hover:bg-[#DD101A]/20"
            >
              Hapus Shift ke-2
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleApplySelectionCode('')}
              className="mt-1.5 w-full py-1 rounded bg-[#DD101A]/10 text-[#DD101A] text-xs font-bold hover:bg-[#DD101A]/20"
            >
              Kosongkan Sel
            </button>
          )}
        </div>
      )}

      <ScheduleImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        schedule={schedule}
        daysInMonth={matrixData?.daysInMonth || new Date(year, month, 0).getDate()}
        employees={matrixData?.rows || []}
        shiftCodes={shiftCodes}
        onImported={loadMatrix}
      />
    </div>
  );
}
