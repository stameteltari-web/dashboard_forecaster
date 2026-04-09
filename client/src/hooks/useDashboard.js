import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '@/api/client';
import { useToast } from '@/context/ToastContext';
import { parseRecalledDailyData, parseRecalledWeeklyData } from '@/utils/wilayahHelpers';
import html2canvas from 'html2canvas';

export function useDashboard() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, row: null });
  const [sosmedModal, setSosmedModal] = useState({ open: false, row: null });
  const [previewHarian, setPreviewHarian] = useState({ open: false, data: null });
  const [previewMingguan, setPreviewMingguan] = useState({ open: false, data: null });

  const refreshData = async () => {
    setLoading(true);
    try {
      const res = await api.getDashboardData();
      setData(res);
    } catch (e) {
      console.error(e);
      showToast('Gagal memuat data dashboard', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshData();
  }, []);

  const executeApproveQC = async () => {
    const row = confirmModal.row;
    setConfirmModal({ isOpen: false, row: null });
    setLoading(true);
    try {
      await api.approveQC(row.tglId, row.type);
      showToast(`${row.type.toUpperCase()} approved successfully!`, 'success');
      await refreshData();
    } catch (e) {
      showToast('Gagal menyetujui QC: ' + e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handlePrintDoc = async (row) => {
    setLoading(true);
    try {
      showToast('Sedang membuat PDF...', 'info');
      const res = await api.generatePDF(row.tglId, row.type);
      
      if (res.status === 'success' && res.url) {
        showToast('PDF Berhasil! Sedang mengonversi ke Image...', 'info');
        try {
          const conv = await api.convertPdfToPng(row.tglId, row.type);
          if (conv.status === 'success') {
            showToast('Ready for Sosmed! Dokumen berhasil dikonversi.', 'success');
            await refreshData();
          }
        } catch (convRelError) {
          showToast('PDF Oke, tapi konversi Image gagal: ' + convRelError.message, 'warning');
        }
        window.open(res.url, '_blank');
      } else {
        showToast('Gagal menghasilkan dokumen: ' + (res.message || 'Error tidak diketahui'), 'error');
      }
    } catch (e) {
      showToast('Error: ' + e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handlePreview = async (row) => {
    setLoading(true);
    try {
      if (row.type === 'harian') {
        const res = await api.recallDaily(row.tglId);
        if (res && res.exists) {
          const parsed = parseRecalledDailyData(res.data);
          setPreviewHarian({ open: true, data: { ...parsed, statusQC: row.statusQC } });
        }
      } else {
        const res = await api.recallWeekly(row.tglId);
        if (res && res.exists) {
          const parsed = parseRecalledWeeklyData(res.data);
          setPreviewMingguan({ open: true, data: { ...parsed, statusQC: row.statusQC } });
        }
      }
    } catch (e) {
      showToast('Gagal memuat preview: ' + e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async (type, date) => {
    setLoading(true);
    try {
      await new Promise(r => setTimeout(r, 600));
      const element = document.getElementById('doc_render_area');
      if (!element) throw new Error('Preview area not found!');

      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false
      });

      const prefix = type === 'harian' ? 'Peringatan_Harian' : 'Prospek_Mingguan';
      const link = document.createElement('a');
      link.download = `${prefix}_${date || 'Draft'}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();

      setPreviewHarian(prev => ({ ...prev, open: false }));
      setPreviewMingguan(prev => ({ ...prev, open: false }));
    } catch (err) {
      showToast('Gagal download: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSendWhatsapp = async (row) => {
    const rawPreviews = row.previewsJson || row.previews_json;
    const hasImages = rawPreviews && (typeof rawPreviews === 'string' ? JSON.parse(rawPreviews).length > 0 : rawPreviews.length > 0);

    if (!hasImages) {
      showToast('Gambar PDF belum siap. Silakan klik tombol "Cetak PDF" terlebih dahulu.', 'warning');
      return;
    }

    setLoading(true);
    try {
      const res = await api.sendToWhatsapp(row.tglId, row.type);
      if (res.status === 'success') {
        showToast(res.message, 'success');
        refreshData();
      } else {
        showToast(res.message || 'Gagal mengirim WhatsApp', 'error');
      }
    } catch (e) {
      showToast('Error: ' + e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleNavHarian = (row) => {
    if (row && row.tglId) {
      navigate('/harian', { state: { tglId: row.tglId, forecaster: row.forecaster, autoStart: true } });
    } else {
      navigate('/harian');
    }
  };

  const handleNavMingguan = (row) => {
    if (row && row.tglId) {
      navigate('/mingguan', { state: { tglId: row.tglId, forecaster: row.forecaster, autoStart: true } });
    } else {
      navigate('/mingguan');
    }
  };

  return {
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
  };
}
