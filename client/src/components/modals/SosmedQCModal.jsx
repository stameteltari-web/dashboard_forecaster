import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ModalWrapper } from '../Modals';

export default function SosmedQCModal({ isOpen, onClose, targetRow, onRefresh }) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState('confirm'); // 'confirm', 'processing', 'review', or 'finalizing'
  const [viewMode, setViewMode] = useState('grid'); // 'grid' or 'carousel'
  const [activeSlide, setActiveSlide] = useState(0);
  const [previews, setPreviews] = useState([]);
  const [resumeUrl, setResumeUrl] = useState('');
  const [selectedIndices, setSelectedIndices] = useState(new Set());
  const [config, setConfig] = useState({ mandatory: [], default: [] });

  const fetchConfig = async () => {
    try {
      const data = await api.getSosmedConfig(targetRow.type);
      const mandatory = data.mandatory_indices || [];
      const defaults = data.default_indices || [];
      setConfig({ mandatory, default: defaults });
      return { mandatory, defaults };
    } catch (e) {
      console.error('Failed to fetch sosmed config', e);
      return { mandatory: [], defaults: [] };
    }
  };

  // Poll for completion when in processing or finalizing state
  useEffect(() => {
    let interval;
    if ((step === 'processing' || step === 'finalizing') && isOpen && targetRow) {
      interval = setInterval(async () => {
        try {
          // Check current row status from DB
          let status = '';
          let previewsJson = '';
          let resumeUrlVal = '';

          if (targetRow.type === 'harian') {
             const res = await api.getHarian(targetRow.tglId);
             if (res.exists && res.data) {
                status = res.data[18]; // status_sosmed
                previewsJson = res.data[22]; // previews_json
                resumeUrlVal = res.data[21]; // resume_url
             }
          } else if (targetRow.type === 'bandara') {
             const res = await api.getBandara(targetRow.tglId);
             if (res.exists && res.data) {
                status = res.data.statusSosmed || res.data.status_sosmed;
                previewsJson = res.data.previewsJson || res.data.previews_json;
                resumeUrlVal = res.data.resumeUrl || res.data.resume_url;
             }
          } else {
             const res = await api.getMingguan(targetRow.tglId);
             if (res.exists && res.data) {
                status = res.data[19]; // status_sosmed (weekly offset +1)
                previewsJson = res.data[23]; // previews_json
                resumeUrlVal = res.data[22]; // resume_url
             }
          }

          if (step === 'processing' && status === 'Ready for QC' && previewsJson) {
             const { mandatory, defaults } = await fetchConfig();
             const p = typeof previewsJson === 'string' ? JSON.parse(previewsJson) : previewsJson;
             setPreviews(p || []);
             setResumeUrl(resumeUrlVal || '');
             const initial = new Set(defaults.filter(idx => idx < (p?.length || 0)));
             setSelectedIndices(initial);
             setStep('review');
             clearInterval(interval);
          } else if (step === 'finalizing' && status === 'Terkirim') {
             showToast('Pengiriman Sosmed Berhasil!', 'success');
             onRefresh();
             onClose();
             clearInterval(interval);
          } else if (status === 'ERROR' || status === 'Gagal') {
             showToast('Pemrosesan gagal.', 'error');
             setStep('confirm');
             clearInterval(interval);
          }
        } catch (e) { console.error('Polling error', e); }
      }, 5000);
    }
    return () => clearInterval(interval);
  }, [step, isOpen, targetRow]);

  // Auto-init for Ready for QC state
  useEffect(() => {
    if (!isOpen || !targetRow) return;

    const checkAndInit = async () => {
      let status = targetRow.statusSosmed || targetRow.status_sosmed;
      let previewsJson = targetRow.previewsJson || targetRow.previews_json;
      let resumeUrl = targetRow.resumeUrl || targetRow.resume_url;

      // Fallback: If status is Ready for QC but data is missing, fetch fresh data
      if (status === 'Ready for QC' && !previewsJson) {
         try {
            let fresh = null;
            if (targetRow.type === 'harian') fresh = await api.getHarian(targetRow.tglId);
            else if (targetRow.type === 'bandara') fresh = await api.getBandara(targetRow.tglId);
            else fresh = await api.getMingguan(targetRow.tglId);
                
            if (fresh.exists && fresh.data) {
               if (targetRow.type === 'bandara') {
                 status = fresh.data.statusSosmed || fresh.data.status_sosmed;
                 previewsJson = fresh.data.previewsJson || fresh.data.previews_json;
                 resumeUrl = fresh.data.resumeUrl || fresh.data.resume_url;
               } else if (targetRow.type === 'mingguan') {
                 status = fresh.data[19];
                 previewsJson = fresh.data[23];
                 resumeUrl = fresh.data[22];
               } else {
                 status = fresh.data[18];
                 previewsJson = fresh.data[22];
                 resumeUrl = fresh.data[21];
               }
            }
         } catch (e) {
            console.error('Failed to fetch fresh data for modal', e);
         }
      }

      console.log('[SosmedModal] Effective Status:', status);
      console.log('[SosmedModal] Effective Previews:', previewsJson ? 'Found' : 'Missing');

      if (previewsJson) {
        // If we already have previews (even if status is still 'Sending' or 'On Process'),
        // we can jump to the review step or at least allow it.
        setStep('assembling');
        setLoading(true);
        const { mandatory, defaults } = await fetchConfig();
        const p = typeof previewsJson === 'string' ? JSON.parse(previewsJson) : previewsJson;
        setPreviews(p || []);
        setResumeUrl(resumeUrl || '');
        const initial = new Set(defaults.filter(idx => idx < (p?.length || 0)));
        setSelectedIndices(initial);
        
        // Satisfying delay
        setTimeout(() => {
           setStep('review');
           setLoading(false);
        }, 1500);
      } else if (status === 'On Process' || status === 'Sending') {
         setStep('processing');
      } else {
        setStep('confirm');
        setPreviews([]);
      }
    };

    checkAndInit();
  }, [isOpen, targetRow]);

  if (!isOpen || !targetRow) return null;

  const handleSend = async () => {
    setLoading(true);
    setStep('processing'); // Visual feedback immediately
    try {
      await api.updateSosmedStatus(targetRow.tglId, 'Sending', targetRow.type);
      const response = await api.sendToN8N(targetRow.tglId, targetRow.type);
      
      if (response && response.status === 'success') {
         if (response.isAsync) {
            showToast('Proses dimulai di background. Menyiapkan pratinjau...', 'info');
            // We stay in 'processing' step, polling will handle the transition to 'review'
         } else if (response.previews && response.previews.length > 0) {
            setStep('assembling');
            const { mandatory, defaults } = await fetchConfig();
            setPreviews(response.previews);
            setResumeUrl(response.resumeUrl);
            const initial = new Set(defaults.filter(idx => idx < response.previews.length));
            setSelectedIndices(initial);
            
            setTimeout(() => {
               setStep('review');
               setLoading(false);
               showToast('Generation selesai. Silahkan tinjau hasil.', 'success');
            }, 2500);
         } else {
            showToast('Proses selesai di server.', 'info');
            onRefresh();
            onClose();
         }
      } else {
         showToast('Gagal mengirim ke Webhook: ' + response?.message, 'error');
         await api.updateSosmedStatus(targetRow.tglId, 'Gagal', targetRow.type);
         setStep('confirm');
      }
    } catch (err) {
      showToast('Error trigger Sosmed: ' + err.message, 'error');
      setStep('confirm');
    } finally {
      setLoading(false);
      onRefresh();
    }
  };

  const handleReset = async () => {
    setLoading(true);
    try {
      await api.updateSosmedStatus(targetRow.tglId, 'Belum Terkirim', targetRow.type);
      showToast('Status berhasil di-reset.', 'info');
      setStep('confirm');
      onRefresh();
    } catch (err) {
      showToast('Gagal reset status: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const toggleSelection = (index) => {
    // Check if mandatory (even if hidden, we keep them in payload)
    if (config.mandatory.includes(index)) return;

    const next = new Set(selectedIndices);
    
    if (targetRow.type === 'harian') {
       // Single Selection Logic for Harian (Radio style)
       // We keep mandatory ones, and allow only one optional one
       const mandatoryIndices = config.mandatory;
       const filtered = new Set(mandatoryIndices.filter(idx => idx < previews.length));
       filtered.add(index);
       setSelectedIndices(filtered);
    } else {
       // Multi Selection for Mingguan
       if (next.has(index)) next.delete(index);
       else next.add(index);
       setSelectedIndices(next);
    }
  };

  const handleFinalize = async () => {
    const optionalCount = Array.from(selectedIndices).filter(idx => !config.mandatory.includes(idx)).length;
    if (optionalCount === 0) {
      return showToast('Pilih setidaknya satu gambar (selain Mandatory) untuk dikirim.', 'warning');
    }

    setLoading(true);
    setStep('finalizing');
    try {
      const selectedUrls = previews.filter((_, i) => selectedIndices.has(i));
      
      const res = await api.resumeSosmed({
        resumeUrl,
        selectedIndices: Array.from(selectedIndices),
        selectedUrls,
        tglId: targetRow.tglId,
        type: targetRow.type
      });

      // If the response already says 'Terkirim', we finish immediately
      if (res.data === 'Terkirim' || res.data?.status === 'Terkirim') {
         showToast('Pengiriman Sosmed Berhasil!', 'success');
         onRefresh();
         onClose();
      } else {
         showToast('Sinyal resume terkirim. Menunggu konfirmasi akhir...', 'info');
      }
    } catch (err) {
      showToast('Gagal mengirim resume: ' + err.message, 'error');
      setStep('review');
      setLoading(false);
    }
  };

  const filteredPreviews = previews.map((url, i) => ({ url, i, isMandatory: config.mandatory.includes(i) }))
                                  .filter(item => !item.isMandatory);

  return (
    <ModalWrapper isOpen={isOpen} onClose={onClose} zIndex="z-[10000]" overlayClass="bg-slate-900/60 backdrop-blur-sm">
      <div className={`bg-white rounded-[2.5rem] overflow-hidden shadow-2xl m-4 border border-slate-100 animate-smooth-expand will-change-[max-width,transform] ${step === 'confirm' ? 'max-w-sm' : 'max-w-5xl w-full'}`}>
        
        {/* Header Section */}
        <div className={`p-8 pb-4 flex items-center justify-between ${step === 'review' ? 'border-b border-slate-50' : ''}`}>
          <div className="flex items-center gap-4">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-xl shrink-0 shadow-lg ${step === 'confirm' ? 'bg-blue-600 text-white' : 'bg-emerald-500 text-white'}`}>
              <i className={step === 'confirm' ? 'fas fa-paper-plane' : 'fas fa-check-double'} />
            </div>
            <div>
               <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest leading-none">
                 {step === 'confirm' ? 'Kirim ke Sosial Media' : 'Review & Kirim'}
               </h3>
               <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tighter mt-1">
                 {targetRow.type} — <span className="text-slate-600">{targetRow.tglId}</span>
               </p>
            </div>
          </div>
          {step === 'review' && (
             <div className="flex items-center gap-3">
                <div className="bg-slate-100 p-1 rounded-xl flex border border-slate-200">
                   <button onClick={() => setViewMode('grid')} className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${viewMode === 'grid' ? 'bg-white shadow text-blue-600' : 'text-slate-400 hover:text-slate-600'}`}>
                      <i className="fas fa-th-large text-xs" />
                   </button>
                   <button onClick={() => setViewMode('carousel')} className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${viewMode === 'carousel' ? 'bg-white shadow text-blue-600' : 'text-slate-400 hover:text-slate-600'}`}>
                      <i className="fas fa-images text-xs" />
                   </button>
                </div>
                <div className="bg-emerald-50 border border-emerald-100 px-4 py-1.5 rounded-full text-[10px] font-black text-emerald-600 uppercase tracking-widest">
                   {selectedIndices.size} Selected
                </div>
             </div>
          )}
        </div>
        
        <div className="p-8 pt-4">
          {step === 'processing' || step === 'assembling' || step === 'finalizing' ? (
            <div key="processing" className="py-12 flex flex-col items-center text-center animate-pulse step-content-fade">
               <div className="w-24 h-24 rounded-[2rem] bg-indigo-50 flex items-center justify-center mb-8 relative">
                  <i className="fas fa-circle-notch fa-spin text-4xl text-indigo-600" />
                  <div className="absolute -top-2 -right-2 w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center text-xs shadow-lg">
                     <i className={step === 'processing' ? 'fas fa-microchip' : step === 'finalizing' ? 'fas fa-paper-plane' : 'fas fa-layer-group'} />
                  </div>
               </div>
               <h3 className="text-lg font-black text-slate-800 uppercase tracking-widest leading-none mb-3">
                  {step === 'processing' ? 'Mohon Tunggu' : step === 'finalizing' ? 'Sedang Mengirim' : 'Mempersiapkan'}
               </h3>
               <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest max-w-[200px] mb-8 leading-relaxed">
                  {step === 'processing' 
                    ? 'n8n sedang mengolah infografis dan narasi untuk Anda...' 
                    : step === 'finalizing'
                    ? 'Menunggu n8n mendistribusikan konten ke media sosial...'
                    : 'Menyusun pratinjau media untuk pengecekan kualitas...'}
               </p>
               {step === 'processing' && (
                  <div className="flex flex-col gap-3 w-full max-w-xs">
                    <button 
                       onClick={onClose}
                       className="w-full bg-slate-100 hover:bg-slate-200 text-slate-500 font-black uppercase text-[10px] tracking-widest px-8 py-4 rounded-2xl transition-all shadow-sm"
                    >
                       Sembunyikan & Lanjutkan Kerja
                    </button>
                    <button 
                       onClick={handleReset}
                       disabled={loading}
                       className="w-full bg-red-50 hover:bg-red-100 text-red-500 font-black uppercase text-[10px] tracking-widest px-8 py-4 rounded-2xl transition-all border border-red-100"
                    >
                       {loading ? <i className="fas fa-circle-notch fa-spin" /> : 'Batal & Reset Status'}
                    </button>
                  </div>
               )}
               {step === 'finalizing' && (
                  <button 
                      onClick={onClose}
                      className="bg-slate-100 hover:bg-slate-200 text-slate-500 font-black uppercase text-[10px] tracking-widest px-8 py-4 rounded-2xl transition-all shadow-sm"
                   >
                      Sembunyikan & Lanjutkan Kerja
                   </button>
               )}
            </div>
          ) : step === 'confirm' ? (
            <div key="confirm" className="step-content-fade">
              <div className="bg-slate-50 rounded-2xl p-5 text-[10px] text-slate-600 mb-8 font-medium leading-relaxed border border-slate-100">
                <p className="mb-4">Sistem akan melakukan pemrosesan di <b>background</b>. Anda bisa melanjutkan pekerjaan lain sementara gambar disiapkan.</p>
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <div className="w-6 h-6 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center text-[10px]">
                      <i className="fas fa-clock" />
                    </div>
                    <span>Proses Background (Non-Blocking)</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-6 h-6 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center text-[10px]">
                      <i className="fas fa-bell" />
                    </div>
                    <span>Notifikasi saat Ready for QC</span>
                  </div>
                </div>
              </div>

              <div className="flex gap-3">
                 <button onClick={onClose} disabled={loading} className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-500 font-black uppercase text-[10px] tracking-widest py-4 rounded-2xl transition shadow-sm">
                    Batal
                 </button>
                 <button onClick={handleSend} disabled={loading} className="flex-2 bg-blue-600 hover:bg-blue-700 text-white font-black uppercase text-[10px] tracking-widest py-4 rounded-2xl shadow-lg transition active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2">
                    {loading ? <i className="fas fa-circle-notch fa-spin" /> : <i className="fas fa-rocket" />}
                    {loading ? 'Starting...' : 'Mulai Proses'}
                 </button>
              </div>
            </div>
          ) : (
            <div key="review" className="space-y-6 step-content-fade">
               <p className="text-[15px] text-slate-400 font-bold uppercase tracking-widest">
                 Mandatory: <span className="text-slate-600">{config.mandatory.join(', ')} (Hidden)</span>
               </p>

               {viewMode === 'grid' ? (
                 <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4 max-h-[50vh] overflow-y-auto pr-2 custom-scrollbar">
                    {filteredPreviews.map(({ url, i }) => (
                      <div key={i} onClick={() => toggleSelection(i)} className={`relative aspect-[3/4] rounded-2xl border-2 transition-all cursor-pointer group overflow-hidden ${selectedIndices.has(i) ? 'border-blue-500 ring-4 ring-blue-500/10' : 'border-slate-100 grayscale-[0.5] opacity-60 hover:opacity-100'}`}>
                         <img src={url} alt={`Slide ${i+1}`} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" />
                         <div className={`absolute top-3 right-3 w-7 h-7 rounded-full flex items-center justify-center shadow-lg transition-all ${selectedIndices.has(i) ? 'bg-blue-500 text-white translate-y-0 opacity-100' : 'bg-white text-slate-300 translate-y-1 opacity-0 group-hover:opacity-100 group-hover:translate-y-0'}`}>
                            <i className="fas fa-check text-[10px]" />
                         </div>
                         <div className="absolute bottom-0 left-0 right-0 bg-linear-to-t from-black/80 to-transparent p-3">
                            <span className="text-[10px] font-black text-white uppercase tracking-widest">SLIDE {i}</span>
                         </div>
                      </div>
                    ))}
                 </div>
               ) : (
                 <div className="relative flex flex-col items-center">
                    <div className="w-full flex justify-between items-center px-4 mb-4">
                       <button onClick={() => setActiveSlide(prev => Math.max(0, prev - 1))} className={`w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200 transition ${activeSlide === 0 ? 'opacity-30 pointer-events-none' : ''}`}>
                          <i className="fas fa-chevron-left" />
                       </button>
                       <div className="text-center">
                          <span className="text-[10px] font-black text-slate-800 uppercase tracking-[0.2em]">Slide {filteredPreviews[activeSlide]?.i}</span>
                       </div>
                       <button onClick={() => setActiveSlide(prev => Math.min(filteredPreviews.length - 1, prev + 1))} className={`w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200 transition ${activeSlide === filteredPreviews.length - 1 ? 'opacity-30 pointer-events-none' : ''}`}>
                          <i className="fas fa-chevron-right" />
                       </button>
                    </div>
                    
                    <div className="w-full max-w-lg aspect-[3/4] bg-slate-100 rounded-[2.5rem] overflow-hidden shadow-2xl relative group">
                       <img src={filteredPreviews[activeSlide]?.url} className="w-full h-full object-contain" alt="Current Slide" />
                       <button 
                         onClick={() => toggleSelection(filteredPreviews[activeSlide]?.i)}
                         className={`absolute bottom-8 left-1/2 -translate-x-1/2 px-10 py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest shadow-2xl transition-all active:scale-95 ${selectedIndices.has(filteredPreviews[activeSlide]?.i) ? 'bg-blue-600 text-white' : 'bg-white text-slate-600'}`}
                       >
                         {selectedIndices.has(filteredPreviews[activeSlide]?.i) ? 'DIPILIH' : 'PILIH SLIDE INI'}
                       </button>
                    </div>
                 </div>
               )}

               <div className="pt-6 flex gap-4 border-t border-slate-50">
                  <button onClick={() => { setStep('confirm'); }} disabled={loading} className="bg-slate-100 hover:bg-slate-200 text-slate-400 font-black uppercase text-[10px] tracking-widest px-8 py-4 rounded-2xl transition">
                    Batal
                  </button>
                  <button onClick={handleFinalize} disabled={loading || Array.from(selectedIndices).filter(idx => !config.mandatory.includes(idx)).length === 0} className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase text-[15px] tracking-widest py-4 rounded-2xl shadow-xl shadow-emerald-500/20 transition-all active:scale-95 flex items-center justify-center gap-3 disabled:opacity-50">
                    {loading ? <i className="fas fa-circle-notch fa-spin" /> : <i className="fas fa-check-circle" />}
                    {loading ? 'Processing...' : `Kirim Sekarang (${selectedIndices.size} Gambar)`}
                  </button>
               </div>
            </div>
          )}
        </div>
      </div>
    </ModalWrapper>
  );
}

