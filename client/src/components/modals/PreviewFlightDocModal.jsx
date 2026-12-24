import React, { useEffect, useState } from 'react';
import { ModalWrapper } from '../Modals';
import api from '../../api/client';

/** onBeforeDownload: dipanggil sebelum mengunduh dari preview form (dokumen belum tentu tersimpan); gagal = unduhan batal. */
export default function PreviewFlightDocModal({ isOpen, onClose, payload, directPdfDoc = null, onBeforeDownload = null }) {
  const [loading, setLoading] = useState(false);
  const [downloadingDocx, setDownloadingDocx] = useState(false);
  const [savingPdf, setSavingPdf] = useState(false);
  const [error, setError] = useState('');
  const [pdfUrl, setPdfUrl] = useState('');
  const [fileName, setFileName] = useState('');

  const loadPreview = async () => {
    if (directPdfDoc?.docKey) {
      setLoading(true);
      setError('');
      setPdfUrl('');
      try {
        const res = await fetch(api.getFlightDocPdfUrl(directPdfDoc.docKey), {
          credentials: 'include',
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.message || 'Gagal memuat PDF Flight Document.');
        }
        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        setPdfUrl(objectUrl);
        setFileName(`FLIGHT_DOC_${directPdfDoc.tglId}_${directPdfDoc.jamUtc}UTC.pdf`);
      } catch (err) {
        setError(err.message || 'Gagal memuat PDF Flight Document.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!payload?.tglId) {
      setError('Tanggal belum dipilih.');
      return;
    }
    setLoading(true);
    setError('');
    setPdfUrl('');
    try {
      const res = await api.previewFlightDocPuppeteer(payload);
      if (res.status === 'success' && res.pdfDataUrl) {
        setPdfUrl(res.pdfDataUrl);
        setFileName(res.fileName || `FLIGHT_DOC_${payload.tglId}_${payload.jamUtc}UTC.pdf`);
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
      loadPreview();
    } else {
      if (pdfUrl && pdfUrl.startsWith('blob:')) {
        URL.revokeObjectURL(pdfUrl);
      }
      setPdfUrl('');
      setError('');
    }
  }, [isOpen, directPdfDoc?.docKey]);

  if (!isOpen) return null;

  const handleDownload = async () => {
    if (!pdfUrl) return;
    if (!directPdfDoc) {
      setSavingPdf(true);
      try {
        await onBeforeDownload?.();
      } catch (err) {
        setError(err.message || 'Gagal menyimpan dokumen. Unduhan dibatalkan.');
        return;
      } finally {
        setSavingPdf(false);
      }
    }
    const link = document.createElement('a');
    link.href = pdfUrl;
    link.setAttribute('download', fileName || 'FLIGHT_DOC_PREVIEW.pdf');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadDocx = async () => {
    setDownloadingDocx(true);
    try {
      let blob;
      let docxName;
      if (directPdfDoc?.docKey) {
        const res = await fetch(api.getFlightDocDocxUrl(directPdfDoc.docKey), {
          credentials: 'same-origin',
        });
        if (!res.ok) throw new Error('Gagal mengunduh DOCX.');
        blob = await res.blob();
        const safeJam = String(directPdfDoc.jamUtc || '00').replace(/:/g, '');
        docxName = `FLIGHT_DOC_${directPdfDoc.tglId}_${safeJam}UTC.docx`;
      } else {
        await onBeforeDownload?.();
        const res = await api.downloadFlightDocDocx(payload);
        blob = res.blob;
        docxName = res.fileName;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', docxName);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || 'Gagal mengunduh DOCX.');
    } finally {
      setDownloadingDocx(false);
    }
  };

  return (
    <ModalWrapper isOpen={isOpen} onClose={onClose} maxWidth="max-w-5xl">
      <div className="p-6">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#182168] flex items-center justify-center">
              <i className="fas fa-file-pdf text-lg"></i>
            </div>
            <div>
              <h3 className="text-base font-black text-[#182168] uppercase tracking-tight">
                {directPdfDoc ? 'PDF Flight Document Tersimpan' : 'Preview Puppeteer — Flight Document'}
              </h3>
              <p className="text-xs text-slate-500">
                {directPdfDoc
                  ? `${directPdfDoc.tglId} • ${directPdfDoc.jamUtc}.00 UTC`
                  : `${payload?.tglId || '-'} • ${payload?.jamUtc || '--'}.00 UTC`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center"
          >
            <i className="fas fa-times"></i>
          </button>
        </div>

        <div className="bg-slate-100 rounded-2xl border border-slate-200 min-h-[68vh] flex items-center justify-center overflow-hidden">
          {loading && (
            <div className="text-center py-12">
              <div className="w-10 h-10 border-4 border-[#182168] border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
              <p className="text-xs font-bold text-slate-600">Merender dokumen via Puppeteer (18 halaman)...</p>
            </div>
          )}

          {!loading && error && (
            <div className="text-center p-8 max-w-md">
              <i className="fas fa-exclamation-triangle text-2xl text-amber-500 mb-2"></i>
              <p className="text-sm font-bold text-slate-700 mb-3">{error}</p>
              <button
                type="button"
                onClick={loadPreview}
                className="px-4 py-2 rounded-xl bg-[#182168] text-white text-xs font-bold hover:opacity-90"
              >
                Coba Lagi
              </button>
            </div>
          )}

          {!loading && !error && pdfUrl && (
            <iframe
              src={pdfUrl}
              title="Flight Document Puppeteer Preview"
              className="w-full h-[70vh] border-0"
            />
          )}
        </div>

        <div className="flex items-center justify-end gap-3 mt-4 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={loadPreview}
            disabled={loading}
            className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 disabled:opacity-50"
          >
            <i className="fas fa-sync-alt mr-1.5"></i>Refresh Preview
          </button>
          <button
            type="button"
            onClick={handleDownloadDocx}
            disabled={downloadingDocx || savingPdf || loading}
            className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-bold hover:opacity-90 disabled:opacity-50"
          >
            <i className={`fas ${downloadingDocx ? 'fa-spinner fa-spin' : 'fa-file-word'} mr-1.5`}></i>
            {downloadingDocx ? 'Generating...' : directPdfDoc ? 'Download DOCX' : 'Simpan & Download DOCX'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={!pdfUrl || loading || savingPdf || downloadingDocx}
            className="px-4 py-2 rounded-xl bg-[#60A945] text-white text-xs font-bold hover:opacity-90 disabled:opacity-50"
          >
            <i className={`fas ${savingPdf ? 'fa-spinner fa-spin' : 'fa-download'} mr-1.5`}></i>
            {savingPdf ? 'Menyimpan...' : directPdfDoc ? 'Download PDF' : 'Simpan & Download PDF'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-300"
          >
            Tutup
          </button>
        </div>
      </div>
    </ModalWrapper>
  );
}
