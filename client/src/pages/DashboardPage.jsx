import React from 'react';
import { useDashboard } from '@/hooks/useDashboard';
import ClockWidget from '@/components/dashboard/ClockWidget';
import SOPCard from '@/components/dashboard/SOPCard';
import SosmedQCModal from '@/components/modals/SosmedQCModal';
import { ConfirmModal } from '@/components/Modals';
import PreviewHarianModal from '@/components/modals/PreviewHarianModal';
import PreviewMingguanModal from '@/components/modals/PreviewMingguanModal';
import ProductionTile from '@/components/dashboard/ProductionTile';
import ArsipTable from '@/components/dashboard/ArsipTable';

export default function DashboardPage() {
  const {
    data,
    loading,
    refreshData,
    confirmModal,
    setConfirmModal,
    sosmedModal,
    setSosmedModal,
    previewHarian,
    setPreviewHarian,
    previewMingguan,
    setPreviewMingguan,
    executeApproveQC,
    handlePrintDoc,
    handlePreview,
    handleDownload,
    handleSendWhatsapp,
    handleNavHarian,
    handleNavMingguan
  } = useDashboard();

  // Helper logic for statuses (kept in page for component coordination)
  const todayRaw = new Date();
  const tzOffset = 8 * 60 * 60 * 1000; // WITA
  const todayWita = new Date(todayRaw.getTime() + tzOffset);
  const todayStr = todayWita.toISOString().split('T')[0];
  const currentDayOfWeek = todayWita.getDay();

  const harianToday = data.find(d => d.type === 'harian' && d.tglId === todayStr);
  const getHarianStatus = () => {
    if (!harianToday) return { code: 'A', text: 'Produk harian belum dibuat' };
    const { statusQC, statusSosmed } = harianToday;
    if (statusQC === 'QC PASS' && statusSosmed === 'Terkirim') return { code: 'C', text: 'Produk hari ini SELESAI!' };
    return { code: 'B', text: 'Sedang Berjalan / Membutuhkan Aksi' };
  };

  const mingguanToday = data.find(d => d.type === 'mingguan' && d.tglId === todayStr);
  const getMingguanStatus = () => {
    if (currentDayOfWeek !== 2 && currentDayOfWeek !== 5) return { code: 'A', text: 'Jadwal Produksi Hanya Selasa & Jumat', disabled: true };
    if (!mingguanToday) return { code: 'B', text: 'Belum dibuat hari ini', disabled: false };
    const { statusQC, statusSosmed } = mingguanToday;
    if (statusQC === 'QC PASS' && statusSosmed === 'Terkirim') return { code: 'D', text: 'Prospek minggu ini OK!', disabled: false };
    return { code: 'C', text: 'Sedang Berjalan / Membutuhkan Aksi', disabled: false };
  };

  return (
    <div className="container mx-auto px-4 py-8 animate-fade-in-up">
      {/* TOP ROW: Clocks + SOP */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-8">
        <div className="lg:col-span-8 flex flex-col justify-center">
          <ClockWidget />
          <div className="mt-6 bg-blue-50 border border-blue-100 p-4 rounded-xl text-[10px] text-blue-700 font-medium flex items-start gap-3 shadow-sm">
            <i className="fas fa-info-circle text-lg mt-0.5" />
            <p className="leading-relaxed">
              Selamat datang di layar operasi <b>Portal Input Data Forecaster BMKG</b>. 
              Gunakan checklist SOP di sebelah kanan dan perhatikan panel produksi untuk memastikan semua produk tepat waktu.
            </p>
          </div>
        </div>
        <div className="lg:col-span-4 h-64 lg:h-auto">
          <SOPCard />
        </div>
      </div>

      {/* PRODUCTION CARDS */}
      <h2 className="text-sm font-black text-slate-700 uppercase tracking-widest mb-4 flex items-center gap-2">
        <i className="fas fa-fire text-amber-500" /> Prioritas Produksi Hari Ini
      </h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10">
        <ProductionTile 
          title="Peringatan Dini Harian"
          subtitle="DAILY"
          type="harian"
          status={getHarianStatus()}
          todayData={harianToday}
          onNav={handleNavHarian}
          onPreview={handlePreview}
          onPrint={handlePrintDoc}
          onSosmed={(row) => setSosmedModal({ open: true, row })}
          onWhatsapp={handleSendWhatsapp}
          onApproveQC={(row) => setConfirmModal({ isOpen: true, row })}
        />
        <ProductionTile 
          title="Prospek Cuaca Mingguan"
          subtitle="TUE / FRI"
          type="mingguan"
          status={getMingguanStatus()}
          todayData={mingguanToday}
          onNav={handleNavMingguan}
          onPreview={handlePreview}
          onPrint={handlePrintDoc}
          onSosmed={(row) => setSosmedModal({ open: true, row })}
          onWhatsapp={handleSendWhatsapp}
          onApproveQC={(row) => setConfirmModal({ isOpen: true, row })}
          accentColor="indigo"
        />
      </div>

      {/* HISTORY TABLE */}
      <ArsipTable 
        data={data}
        loading={loading}
        onRefresh={refreshData}
        onPreview={handlePreview}
        onPrint={handlePrintDoc}
        onNav={(row) => row.type === 'harian' ? handleNavHarian(row) : handleNavMingguan(row)}
        onSosmed={(row) => setSosmedModal({ open: true, row })}
        onWhatsapp={handleSendWhatsapp}
        onApproveQC={(row) => setConfirmModal({ isOpen: true, row })}
      />
      
      {/* Modals */}
      <SosmedQCModal 
        isOpen={sosmedModal.open} 
        onClose={() => setSosmedModal({ open: false, row: null })} 
        targetRow={sosmedModal.row}
        onRefresh={refreshData}
      />

      <ConfirmModal 
        isOpen={confirmModal.isOpen}
        title="Konfirmasi QC"
        message={`Setujui QC (QC PASS) untuk ${confirmModal.row?.type.toUpperCase()} tanggal ${confirmModal.row?.tglId}?`}
        onConfirm={executeApproveQC}
        onCancel={() => setConfirmModal({ isOpen: false, row: null })}
        confirmText="Setujui Sekarang"
        type="info"
      />

      {previewHarian.data && (
        <PreviewHarianModal
          isOpen={previewHarian.open}
          onClose={() => setPreviewHarian({ open: false, data: null })}
          onDownload={() => handleDownload('harian', previewHarian.data.date)}
          {...previewHarian.data}
        />
      )}

      {previewMingguan.data && (
        <PreviewMingguanModal
          isOpen={previewMingguan.open}
          onClose={() => setPreviewMingguan({ open: false, data: null })}
          onDownload={() => handleDownload('mingguan', previewMingguan.data.date)}
          {...previewMingguan.data}
        />
      )}
    </div>
  );
}
