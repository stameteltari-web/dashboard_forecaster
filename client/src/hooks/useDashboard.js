import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '@/api/client';
import { useToast } from '@/context/ToastContext';
import { parseRecalledDailyData, parseRecalledWeeklyData } from '@/utils/wilayahHelpers';
import { useDataChange } from '@/hooks/useRealtime';
import { saveBlob } from '@/utils/saveBlob';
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
  const [previewBandara, setPreviewBandara] = useState({ open: false, data: null });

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

  // Data produk berubah (dari komputer lain atau proses di server): muat ulang tanpa mengunci tombol.
  useDataChange(['produk'], () => {
    api.getDashboardData().then(setData).catch((e) => console.error('Realtime refresh error:', e));
  }, { includeOwn: true });

  // Compute a stable boolean — only changes when pending state actually changes
  const hasPending = useMemo(() => data.some(row =>
    row.statusSosmed === 'On Process' ||
    row.statusSosmed === 'Sending' ||
    row.status_sosmed === 'On Process' ||
    row.status_sosmed === 'Sending'
  ), [data]);

  // Background Auto-Sync: poll only while items are in transit
  useEffect(() => {
    if (!hasPending) return;

    const interval = setInterval(async () => {
      try {
        const res = await api.getDashboardData();
        setData(res);
      } catch (e) {
        console.error('Auto-sync poll error:', e);
      }
    }, 10000);

    return () => clearInterval(interval);
  }, [hasPending]);

  const executeApproveQC = async () => {
    const row = confirmModal.row;
    setConfirmModal({ isOpen: false, row: null });
    setLoading(true);
    try {
      await api.approveQC(row.tglId, row.type, row.recordId);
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

  const handlePrintPuppeteer = async (row) => {
    setLoading(true);
    try {
      showToast('Membuat PDF, mohon tunggu...', 'info');
      const res = await api.generatePDFPuppeteer(row.tglId, row.type);
      
      if (res.status === 'queued' && res.jobId) {
        // Polling logic
        const pollInterval = setInterval(async () => {
          try {
            const pollRes = await api.pollJobStatus(res.jobId);
            if (pollRes.status === 'completed') {
              clearInterval(pollInterval);
              const { blob, fileName } = await api.downloadPdfFile(pollRes.result.url);
              saveBlob(blob, fileName);
              setLoading(false);
              showToast(`PDF berhasil diunduh: ${fileName}`, 'success');
            } else if (pollRes.status === 'failed' || pollRes.status === 'error') {
              clearInterval(pollInterval);
              setLoading(false);
              showToast('Gagal membuat PDF: ' + (pollRes.error || pollRes.message), 'error');
            }
            // If running or queued, keep polling
          } catch (pollErr) {
            clearInterval(pollInterval);
            setLoading(false);
            showToast('Gagal mengunduh PDF: ' + pollErr.message, 'error');
          }
        }, 2000);
      } else {
        showToast('Gagal membuat PDF: ' + (res.message || 'Error tidak diketahui'), 'error');
        setLoading(false);
      }
    } catch (e) {
      showToast('Error: ' + e.message, 'error');
      setLoading(false);
    }
  };

  // Bandara tidak punya PDF: yang diunduh semua slide infografisnya (ZIP), sama dengan Unduh & Simpan di form.
  const handleDownloadBandara = async (row) => {
    setLoading(true);
    try {
      showToast('Membuat infografis Bandara, mohon tunggu...', 'info');
      const { blob, fileName } = await api.downloadInfographicZip({ type: 'bandara', tglId: row.tglId });
      saveBlob(blob, fileName);
      showToast(`Infografis berhasil diunduh: ${fileName}`, 'success');
    } catch (e) {
      showToast('Gagal mengunduh infografis: ' + e.message, 'error');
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
      } else if (row.type === 'bandara') {
        const res = await api.recallBandara(row.tglId);
        if (res && res.exists) {
          // data format from recallBandara matches frontend requirements structure
          setPreviewBandara({ open: true, data: { ...res.data, statusQC: row.statusQC } });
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
    console.log(`[Download] Starting capture for ${type} (${date})`);
    
    try {
      await new Promise(r => setTimeout(r, 1000));
      
      const element = document.getElementById('doc_render_area');
      if (!element) {
        showToast('Capture failed: Render element not found', 'error');
        return;
      }

      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#ffffff',
        logging: true,
        onclone: (clonedDoc) => {
          const clonedArea = clonedDoc.getElementById('doc_render_area');
          if (clonedArea) clonedArea.style.transform = 'none';
        }
      });

      if (!canvas || canvas.width === 0) throw new Error('Empty Canvas');

      // Use toDataURL but force octet-stream to trigger a "real" file download in stubborn browsers
      const dataUrl = canvas.toDataURL('image/png');
      let prefix = 'Peringatan';
      if (type === 'mingguan') prefix = 'Prospek';
      else if (type === 'bandara') prefix = 'Bandara';
      
      const safeDate = (date || 'File').replace(/[^\w-]/g, '_');
      const fileName = `${prefix}_${safeDate}.png`;

      console.log(`[Download] Triggering download: ${fileName}`);

      // Create a blob from the dataURL to use URL.createObjectURL (more stable than huge dataURIs)
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      
      // Use a hidden iframe or octet-stream trick if needed, but standard link is usually best
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', fileName);
      link.style.display = 'none';
      
      document.body.appendChild(link);
      link.click();
      
      showToast(`Download started: ${fileName}`, 'success');

      // Close modals after download
      setPreviewHarian({ open: false, data: null });
      setPreviewMingguan({ open: false, data: null });
      setPreviewBandara({ open: false, data: null });

      setTimeout(() => {
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }, 5000); // Generous cleanup

    } catch (err) {
      console.error('[Download] Capture system error:', err);
      showToast('Download Error: ' + err.message, 'error');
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

  const handleNavBandara = (row) => {
    if (row && row.tglId) {
      navigate('/bandara', { state: { tglId: row.tglId, forecaster: row.forecaster, autoStart: true } });
    } else {
      // For Bandara, default to tomorrow's date based on WITA (Makassar)
      const now = new Date();
      const tomorrow = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Makassar' }));
      tomorrow.setDate(tomorrow.getDate() + 1);
      
      const yyyy = tomorrow.getFullYear();
      const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
      const dd = String(tomorrow.getDate()).padStart(2, '0');
      
      const tomorrowStr = `${yyyy}-${mm}-${dd}`;
      navigate('/bandara', { state: { tglId: tomorrowStr, autoStart: true } });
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
    previewBandara,
    setPreviewBandara,
    executeApproveQC,
    handlePrintDoc,
    handlePreview,
    handleDownload,
    handleSendWhatsapp,
    handleNavHarian,
    handleNavMingguan,
    handleNavBandara,
    handlePrintPuppeteer,
    handleDownloadBandara
  };
}
