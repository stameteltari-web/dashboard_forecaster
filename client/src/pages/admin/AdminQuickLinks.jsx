import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/Modals';
import { 
  Globe, 
  Wind, 
  Zap, 
  FileText, 
  CloudRain, 
  AlertTriangle, 
  Plus, 
  Trash2, 
  Edit, 
  Loader2, 
  ExternalLink 
} from 'lucide-react';

const AVAILABLE_ICONS = [
  { name: 'Globe', icon: Globe },
  { name: 'Wind', icon: Wind },
  { name: 'Zap', icon: Zap },
  { name: 'FileText', icon: FileText },
  { name: 'CloudRain', icon: CloudRain },
  { name: 'AlertTriangle', icon: AlertTriangle },
];

const AVAILABLE_COLORS = [
  { label: 'Blue', value: 'bg-blue-600/80 hover:bg-blue-600' },
  { label: 'Emerald', value: 'bg-emerald-600/80 hover:bg-emerald-600' },
  { label: 'Orange', value: 'bg-orange-600/80 hover:bg-orange-600' },
  { label: 'Indigo', value: 'bg-indigo-600/80 hover:bg-indigo-600' },
  { label: 'Sky', value: 'bg-sky-600/80 hover:bg-sky-600' },
  { label: 'Red', value: 'bg-red-600/80 hover:bg-red-600' },
  { label: 'Slate', value: 'bg-slate-600/80 hover:bg-slate-600' },
];

export default function AdminQuickLinks() {
  const [links, setLinks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({ id: null, label: '', url: '', icon: 'Globe', color: 'bg-blue-600/80 hover:bg-blue-600' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, id: null });
  const { showToast } = useToast();

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await api.getQuickLinks();
      setLinks(data);
    } catch (err) {
      showToast('Gagal memuat data link', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleEdit = (link) => {
    setFormData({ id: link.id, label: link.label, url: link.url, icon: link.icon, color: link.color });
    setIsEditing(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = (id) => {
    setConfirmModal({ isOpen: true, id });
  };

  const executeDelete = async () => {
    const id = confirmModal.id;
    setConfirmModal({ isOpen: false, id: null });
    try {
      await api.deleteQuickLink(id);
      showToast('Link berhasil dihapus', 'success');
      loadData();
    } catch (err) {
      showToast('Gagal menghapus link', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (isEditing) {
        await api.updateQuickLink(formData.id, formData);
        showToast('Link diperbarui!', 'success');
      } else {
        await api.createQuickLink(formData);
        showToast('Link ditambahkan!', 'success');
      }
      setIsEditing(false);
      setFormData({ id: null, label: '', url: '', icon: 'Globe', color: 'bg-blue-600/80 hover:bg-blue-600' });
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan link', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="flex flex-col md:flex-row gap-6">
        {/* Form Card */}
        <div className="w-full md:w-1/3">
          <div className="bg-white dark:bg-slate-800 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm p-6 sticky top-24">
            <h2 className="text-xs font-black uppercase tracking-[0.2em] mb-6 flex items-center gap-2 text-slate-700 dark:text-slate-200">
              <Globe size={16} className="text-blue-500" />
              {isEditing ? 'Edit Quick Link' : 'Tambah Link Baru'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Label Link</label>
                <input 
                   required
                   type="text" 
                   value={formData.label}
                   onChange={e => setFormData({ ...formData, label: e.target.value })}
                   className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm font-bold focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all focus:outline-none placeholder:text-slate-300 dark:placeholder:text-slate-600"
                   placeholder="Contoh: Himawari-9"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">URL Endpoint</label>
                <input 
                   required
                   type="url" 
                   value={formData.url}
                   onChange={e => setFormData({ ...formData, url: e.target.value })}
                   className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm font-bold focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all focus:outline-none placeholder:text-slate-300 dark:placeholder:text-slate-600"
                   placeholder="https://..."
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                 <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Pilih Ikon</label>
                    <div className="grid grid-cols-3 gap-2">
                       {AVAILABLE_ICONS.map(item => {
                         const IconComp = item.icon;
                         return (
                           <button 
                             key={item.name}
                             type="button"
                             onClick={() => setFormData({ ...formData, icon: item.name })}
                             className={`p-2 rounded-lg border transition-all flex items-center justify-center ${formData.icon === item.name ? 'bg-blue-600 border-blue-600 text-white shadow-md' : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500'}`}
                             title={item.name}
                           >
                              <IconComp size={18} />
                           </button>
                         );
                       })}
                    </div>
                 </div>
                 <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Warna Aksen</label>
                    <div className="grid grid-cols-4 gap-2">
                       {AVAILABLE_COLORS.map(color => (
                         <button 
                           key={color.label}
                           type="button"
                           onClick={() => setFormData({ ...formData, color: color.value })}
                           className={`w-full aspect-square rounded-lg border-2 transition-all ${color.value.split(' ')[0]} ${formData.color === color.value ? 'border-blue-500 scale-110 shadow-lg' : 'border-transparent opacity-60 hover:opacity-100'}`}
                           title={color.label}
                         ></button>
                       ))}
                    </div>
                 </div>
              </div>

              <div className="pt-2 flex gap-3">
                <button 
                  type="submit" 
                  disabled={isSubmitting}
                  className="flex-1 bg-[#002d5e] hover:bg-blue-800 text-white font-black uppercase tracking-[0.2em] text-[10px] py-4 rounded-xl shadow-lg transition-all active:scale-95 flex items-center justify-center gap-2"
                >
                  {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} 
                  {isEditing ? 'Perbarui Link' : 'Tambah Link'}
                </button>
                {isEditing && (
                  <button 
                    type="button" 
                    onClick={() => { setIsEditing(false); setFormData({ id: null, label: '', url: '', icon: 'Globe', color: 'bg-blue-600/80 hover:bg-blue-600' }); }}
                    className="bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 px-4 rounded-xl hover:bg-slate-200 transition-all font-bold uppercase text-[10px] tracking-widest"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>

        {/* List View */}
        <div className="w-full md:w-2/3">
          <div className="bg-white dark:bg-slate-800 rounded-[2rem] border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden min-h-[400px]">
            <div className="bg-slate-50/50 dark:bg-slate-900/50 px-6 py-4 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center">
              <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Daftar Link Aktif</h3>
              <span className="text-[10px] font-bold text-blue-600 bg-blue-50 dark:bg-blue-900/40 px-3 py-1 rounded-full border border-blue-100 dark:border-blue-800 uppercase">{links.length} Resources</span>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 p-6">
              {isLoading ? (
                <div className="col-span-full py-20 text-center text-xs text-slate-400 italic">
                   <Loader2 size={32} className="animate-spin text-blue-500 mx-auto mb-4 opacity-20" />
                   Memuat resources...
                </div>
              ) : links.length === 0 ? (
                <div className="col-span-full py-20 text-center text-xs text-slate-400 italic">
                  Belum ada link resources dikonfigurasi.
                </div>
              ) : links.map(link => {
                const IconComp = AVAILABLE_ICONS.find(i => i.name === link.icon)?.icon || Globe;
                return (
                  <div key={link.id} className="group relative bg-slate-50 dark:bg-zinc-900/30 p-6 rounded-[2.5rem] border border-slate-100 dark:border-slate-800 hover:border-blue-200 dark:hover:border-blue-900 transition-all hover:shadow-2xl hover:shadow-blue-500/5">
                    <div className="flex items-center gap-5">
                      <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-white shadow-xl ${link.color || 'bg-slate-600'}`}>
                        <IconComp size={28} />
                      </div>
                      <div className="flex-1 min-w-0">
                         <h4 className="text-sm font-black text-slate-700 dark:text-slate-200 uppercase tracking-tighter truncate">{link.label}</h4>
                         <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 truncate mb-1">{link.url}</p>
                         <a href={link.url} target="_blank" rel="noopener noreferrer" className="text-[10px] font-black text-blue-500 bg-blue-50 dark:bg-blue-900/30 px-2 py-0.5 rounded-md flex items-center gap-1 w-fit border border-blue-100 dark:border-blue-900/50">
                            VISIT <ExternalLink size={8} />
                         </a>
                      </div>
                    </div>
                    
                    <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button 
                        onClick={() => handleEdit(link)} 
                        className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 text-amber-600 shadow-lg border border-amber-100 dark:border-amber-900/30 flex items-center justify-center hover:bg-amber-600 hover:text-white transition-all"
                      >
                        <Edit size={16} />
                      </button>
                      <button 
                        onClick={() => handleDelete(link.id)} 
                        className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 text-red-600 shadow-lg border border-red-100 dark:border-red-900/30 flex items-center justify-center hover:bg-red-600 hover:text-white transition-all"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal 
        isOpen={confirmModal.isOpen}
        title="Hapus Quick Access"
        message="Link ini akan dihapus dari dashboard utama untuk semua petugas. Lanjutkan?"
        onConfirm={executeDelete}
        onCancel={() => setConfirmModal({ isOpen: false, id: null })}
        confirmText="Ya, Hapus Link"
        type="danger"
      />
    </div>
  );
}
