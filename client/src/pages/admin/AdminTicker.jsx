import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/Modals';
import { Zap, Plus, Trash2, Power, Loader2 } from 'lucide-react';

export default function AdminTicker() {
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [content, setContent] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, id: null });
  const { showToast } = useToast();

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await api.getTickerAdmin();
      setMessages(data);
    } catch (err) {
      showToast('Gagal memuat data ticker', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleToggle = async (id) => {
    try {
      await api.toggleTicker(id);
      showToast('Status diperbarui!', 'success');
      setMessages(messages.map(m => m.id === id ? { ...m, is_active: !m.is_active } : m));
    } catch (err) {
      showToast('Gagal mengupdate status', 'error');
    }
  };

  const handleDelete = (id) => {
    setConfirmModal({ isOpen: true, id });
  };

  const executeDelete = async () => {
    const id = confirmModal.id;
    setConfirmModal({ isOpen: false, id: null });
    try {
      await api.deleteTicker(id);
      showToast('Pesan berhasil dihapus', 'success');
      setMessages(messages.filter(m => m.id !== id));
    } catch (err) {
      showToast('Gagal menghapus pesan', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim()) return;
    
    setIsSubmitting(true);
    try {
      const newMessage = await api.createTicker({ content });
      showToast('Pesan ticker ditambahkan!', 'success');
      setMessages([newMessage, ...messages]);
      setContent('');
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan pesan', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="flex flex-col md:flex-row gap-6">
        {/* Form Card */}
        <div className="w-full md:w-1/3">
          <div className="bg-white rounded-[2rem] border border-slate-200 shadow-sm p-6 sticky top-24">
            <h2 className="text-xs font-black uppercase tracking-[0.2em] mb-6 flex items-center gap-2 text-slate-700">
              <Zap size={16} className="text-amber-500 fill-amber-500" />
              Kelola Running Ticker
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Pesan Informasi</label>
                <textarea 
                   required
                   rows="4"
                   value={content}
                   onChange={e => setContent(e.target.value)}
                   className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all focus:outline-none resize-none placeholder:italic"
                   placeholder="Tulis pesan informasi di sini..."
                ></textarea>
                <p className="mt-2 text-[10px] text-slate-400 font-medium italic">* Pesan akan muncul secara bergantian di ticker atas.</p>
              </div>

              <button 
                type="submit" 
                disabled={isSubmitting || !content.trim()}
                className="w-full bg-[#002d5e] hover:bg-blue-800 disabled:opacity-50 text-white font-black uppercase tracking-[0.2em] text-[10px] py-4 rounded-xl shadow-lg transition-all active:scale-95 flex items-center justify-center gap-2"
              >
                {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} 
                Publikasikan Pesan
              </button>
            </form>
          </div>
        </div>

        {/* List View */}
        <div className="w-full md:w-2/3">
          <div className="bg-white rounded-[2rem] border border-slate-200 shadow-sm overflow-hidden min-h-[400px]">
            <div className="bg-slate-50/50 px-6 py-4 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-500">Daftar Pesan Aktif</h3>
              <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-full border border-blue-100 uppercase">{messages.length} Pesan</span>
            </div>
            
            <div className="divide-y divide-slate-100">
              {isLoading ? (
                <div className="py-20 text-center text-xs text-slate-400 italic">
                   <Loader2 size={32} className="animate-spin text-blue-500 mx-auto mb-4 opacity-20" />
                   Memuat data ticker...
                </div>
              ) : messages.length === 0 ? (
                <div className="py-20 text-center text-xs text-slate-400 italic">
                  Belum ada pesan ticker. Tambahkan pesan baru untuk ditampilkan.
                </div>
              ) : messages.map(msg => (
                <div key={msg.id} className={`p-6 hover:bg-slate-50 transition-colors flex items-start gap-4 ${!msg.is_active ? 'opacity-60 grayscale-[0.5]' : ''}`}>
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${msg.is_active ? 'bg-amber-100 text-amber-600 shadow-inner' : 'bg-slate-100 text-slate-400'}`}>
                    <Zap size={18} className={msg.is_active ? 'fill-amber-500' : ''} />
                  </div>
                  <div className="flex-1 min-w-0">
                     <p className="text-sm font-bold text-slate-700 leading-relaxed mb-1 capitalize">
                       {msg.content}
                     </p>
                     <div className="flex items-center gap-3">
                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-tighter">
                          {new Date(msg.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </span>
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded uppercase tracking-widest ${msg.is_active ? 'bg-emerald-100 text-emerald-600 border border-emerald-200' : 'bg-slate-200 text-slate-500'}`}>
                          {msg.is_active ? 'Active' : 'Hidden'}
                        </span>
                     </div>
                  </div>
                  <div className="flex gap-2">
                    <button 
                      onClick={() => handleToggle(msg.id)} 
                      title={msg.is_active ? 'Sembunyikan' : 'Tampilkan'}
                      className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all border shadow-sm ${msg.is_active ? 'bg-blue-50 text-blue-600 border-blue-100 hover:bg-blue-600 hover:text-white' : 'bg-slate-50 text-slate-400 border-slate-200 hover:bg-slate-200'}`}
                    >
                      <Power size={16} />
                    </button>
                    <button 
                      onClick={() => handleDelete(msg.id)} 
                      title="Hapus Pesan"
                      className="w-9 h-9 rounded-xl flex items-center justify-center bg-red-50 text-red-600 border border-red-100 shadow-sm hover:bg-red-600 hover:text-white transition-all"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal 
        isOpen={confirmModal.isOpen}
        title="Hapus Pesan Ticker"
        message="Yakin ingin menghapus pesan ini secara permanen? Tindakan ini tidak dapat dibatalkan."
        onConfirm={executeDelete}
        onCancel={() => setConfirmModal({ isOpen: false, id: null })}
        confirmText="Hapus Selamanya"
        type="danger"
      />
    </div>
  );
}
