import React, { useEffect, useState } from 'react';
import { ModalWrapper } from '../Modals';
import { buildDailySavePayload } from '../../utils/wilayahHelpers';
import api from '../../api/client';

export default function PreviewHarianModal({
  isOpen,
  onClose,
  date,
  forecaster,
  checkboxState,
  dinamikaPoints,
  himbauanPoints,
  statusQC = 'NEED QC'
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [previewImage, setPreviewImage] = useState('');
  const [fileName, setFileName] = useState('');

  const fetchPreview = async () => {
    if (!date) {
      setError('Tanggal belum dipilih.');
      return;
    }
    setLoading(true);
    setError('');
    setPreviewImage('');
    try {
      const payload = buildDailySavePayload({
        date,
        forecaster,
        checkboxState,
        dinamikaPoints,
        himbauanPoints,
      });
      const res = await api.previewHarianPuppeteer({ ...payload, statusQC });
      if (res.status === 'success' && res.image) {
        setPreviewImage(res.image);
        setFileName(res.fileName || `Peringatan_Dini_${date}.png`);
      } else {
        setError(res.message || 'Gagal memuat preview Puppeteer.');
      }
    } catch (err) {
      setError(err.message || 'Gagal memuat preview Puppeteer.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchPreview();
    } else {
      setPreviewImage('');
      setError('');
    }
  }, [isOpen, date, forecaster, statusQC]);

  if (!isOpen) return null;

  const handleDownloadImage = async () => {
    if (!previewImage) return;
    const res = await fetch(previewImage);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', fileName || `Peringatan_Dini_${date || 'File'}.png`);
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    onClose();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 5000);
  };

  return (
    <ModalWrapper isOpen={isOpen} onClose={onClose} zIndex="z-[10000]" overlayClass="bg-slate-900/90">
      <div className="bg-slate-200 rounded-3xl w-full max-w-5xl max-h-[95vh] flex flex-col shadow-2xl overflow-hidden animate-drop-in">
        <div className="p-4 bg-white border-b flex justify-between items-center px-8">
          <div className="flex items-center gap-2 text-slate-500">
            <i className="fas fa-eye text-lg"></i>
            <span className="font-black uppercase text-xs italic tracking-widest">
              Technical Preview & QC (Puppeteer)
            </span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled
              title="Fitur kirim preview akan segera tersedia"
              className="bg-blue-600 text-white px-5 py-2 rounded-xl text-xs font-black shadow-md flex items-center gap-2 opacity-50 cursor-not-allowed"
            >
              <i className="fas fa-paper-plane"></i> KIRIM PREVIEW
            </button>
            <button
              onClick={handleDownloadImage}
              disabled={loading || !previewImage}
              className="bg-emerald-600 text-white px-6 py-2 rounded-xl text-xs font-black shadow-md flex items-center gap-2 transition hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
            >
              <i className="fas fa-cloud-download-alt"></i> DOWNLOAD GAMBAR
            </button>
            <button
              onClick={onClose}
              className="bg-slate-100 text-slate-500 px-4 py-2 rounded-xl text-xs font-bold hover:bg-slate-200 uppercase transition"
            >
              Batal
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-8 md:p-12 flex justify-center items-start custom-scrollbar" style={{ backgroundColor: 'rgba(100, 116, 139, 0.5)' }}>
          {loading ? (
            <div className="bg-white rounded-2xl p-8 shadow-xl flex flex-col items-center gap-3 my-auto">
              <i className="fas fa-circle-notch fa-spin text-3xl text-blue-600"></i>
              <span className="font-bold text-slate-700 text-xs uppercase tracking-widest">
                Membuat Preview Puppeteer...
              </span>
            </div>
          ) : error ? (
            <div className="bg-white rounded-2xl p-8 shadow-xl flex flex-col items-center gap-4 my-auto max-w-md text-center">
              <i className="fas fa-exclamation-triangle text-3xl text-red-500"></i>
              <p className="text-sm font-semibold text-slate-700">{error}</p>
              <button
                onClick={fetchPreview}
                className="bg-blue-600 text-white px-5 py-2 rounded-xl text-xs font-bold hover:bg-blue-700 transition"
              >
                Coba Lagi
              </button>
            </div>
          ) : previewImage ? (
            <img
              src={previewImage}
              alt="Preview Peringatan Dini 3 Harian"
              className="mx-auto w-[800px] max-w-full h-auto shadow-2xl bg-white"
            />
          ) : null}
        </div>
      </div>
    </ModalWrapper>
  );
}
