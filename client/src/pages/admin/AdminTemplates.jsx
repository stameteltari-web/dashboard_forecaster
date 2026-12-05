import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/Modals';

const PRODUCT_CATEGORIES = {
  harian: ['Dinamika Atmosfer', 'Himbauan', 'Peringatan Dini'],
  mingguan: ['Musim', 'Regional Dynamic', 'Kelembaban', 'Significant Weather', 'Dinamika Atmosfer', 'Himbauan', 'Peringatan Dini'],
  bandara: ['Peringatan Dini Bandara'],
  aerodrome: ['Aerodrome Warning', 'Wind Shear Warning', 'Remark / Trend'],
  flight: ['Flight Document', 'SIGMET / Catatan Penerbangan'],
};

export default function AdminTemplates({ lockedProduct = null }) {
  const defaultCats = PRODUCT_CATEGORIES[lockedProduct] || PRODUCT_CATEGORIES.harian;
  const [templates, setTemplates] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({ id: null, category: defaultCats[0], text: '' });
  const [filterCategory, setFilterCategory] = useState('All');
  const [selectedIds, setSelectedIds] = useState([]);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, id: null });
  const { showToast } = useToast();

  useEffect(() => {
    const cats = PRODUCT_CATEGORIES[lockedProduct] || PRODUCT_CATEGORIES.harian;
    setFormData({ id: null, category: cats[0], text: '' });
    setFilterCategory('All');
    setIsEditing(false);
  }, [lockedProduct]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await api.getAllTemplates(lockedProduct);
      setTemplates(data);
    } catch (err) {
      showToast('Gagal memuat data templates', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [lockedProduct]);

  const handleEdit = (tmpl) => {
    setFormData({ id: tmpl.id, category: tmpl.category, text: tmpl.text });
    setIsEditing(true);
  };

  const toggleSelect = (id) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const handleDelete = async (id) => {
    setConfirmModal({ isOpen: true, id });
  };

  const executeDelete = async () => {
    const id = confirmModal.id;
    setConfirmModal({ isOpen: false, id: null });
    try {
      if (id === 'bulk') {
        await Promise.all(selectedIds.map(sid => api.deleteTemplate(sid)));
        showToast(`${selectedIds.length} Template berhasil dihapus`, 'success');
        setSelectedIds([]);
      } else {
        await api.deleteTemplate(id);
        showToast('Template berhasil dihapus', 'success');
        setSelectedIds(prev => prev.filter(i => i !== id));
      }
      loadData();
    } catch (err) {
      showToast('Gagal menghapus template', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (isEditing) {
        await api.updateTemplate(formData.id, { category: formData.category, text: formData.text, product_id: lockedProduct || 'harian' });
        showToast('Template diperbarui!', 'success');
      } else {
        await api.createTemplate({ category: formData.category, text: formData.text, product_id: lockedProduct || 'harian' });
        showToast('Template ditambahkan!', 'success');
      }
      setIsEditing(false);
      setFormData({ id: null, category: defaultCats[0], text: '' });
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan template', 'error');
    }
  };

  // Group by category
  const groupedTmpls = templates.reduce((acc, curr) => {
    const cat = curr.category || 'Uncategorized';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(curr);
    return acc;
  }, {});

  // Dynamic categories: scoped strictly to lockedProduct
  const standardCats = defaultCats;
  const dbCats = Object.keys(groupedTmpls).filter(c => !standardCats.includes(c));
  const categories = [...standardCats, ...dbCats];
  const displayedCategories = filterCategory === 'All' ? categories : categories.filter(c => c === filterCategory);

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="flex flex-col gap-6">
        {/* Form Modal/Card */}
        <div className="w-full">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
            <h2 className="text-sm font-black uppercase tracking-widest mb-4 flex items-center gap-2 text-slate-700">
              <i className="fas fa-file-alt text-blue-500"></i>
              {isEditing ? 'Edit Template' : 'Tambah Template Baru'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Kategori</label>
                <select 
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none"
                  value={formData.category}
                  onChange={(e) => setFormData({...formData, category: e.target.value})}
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Paragraf Template</label>
                <textarea 
                   required
                   rows="6"
                   value={formData.text}
                   onChange={e => setFormData({ ...formData, text: e.target.value })}
                   className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none resize-y"
                   placeholder="Masukkan teks narasi BMKG standar di sini..."
                ></textarea>
              </div>
              
              <div className="pt-2 flex gap-2">
                <button type="submit" className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-black uppercase tracking-widest text-[10px] py-3 rounded-xl shadow-md transition-all active:scale-95">
                  <i className="fas fa-save mr-1"></i> Simpan
                </button>
                {isEditing && (
                  <button 
                    type="button" 
                    onClick={() => { setIsEditing(false); setFormData({ id: null, category: 'Musim', text: '' }); }}
                    className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-black uppercase tracking-widest text-[10px] py-3 rounded-xl transition-all active:scale-95"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>

        {/* List View Component */}
        <div className="w-full space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex flex-wrap gap-2 items-center justify-between">
            <div className="flex flex-wrap gap-2 items-center">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mr-2"><i className="fas fa-filter mr-1"></i> Filter:</span>
              <button 
                onClick={() => setFilterCategory('All')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase transition-all ${filterCategory === 'All' ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}
              >
                Semua
              </button>
              {categories.map(cat => (
                <button 
                  key={cat}
                  onClick={() => setFilterCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase transition-all ${filterCategory === cat ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}
                >
                  {cat}
                </button>
              ))}
            </div>
            {selectedIds.length > 0 && (
              <button 
                onClick={() => setConfirmModal({ isOpen: true, id: 'bulk' })}
                className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg text-[10px] font-bold uppercase transition-all shadow-md flex items-center gap-2 animate-fade-in-up"
              >
                <i className="fas fa-trash-alt"></i> Hapus {selectedIds.length} Terpilih
              </button>
            )}
          </div>

          {isLoading ? (
             <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-12 text-center text-slate-400">
               <i className="fas fa-circle-notch fa-spin text-2xl text-blue-500 mb-3" /><br/>
               Memuat Templates...
             </div>
          ) : (
            displayedCategories.map(cat => (
              <div key={cat} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden mb-6">
                <div className="bg-slate-50 px-6 py-3 border-b border-slate-100 flex items-center gap-2">
                  <div className="w-6 h-6 rounded bg-indigo-100 text-indigo-600 flex justify-center items-center">
                    <i className="fas fa-tag text-xs" />
                  </div>
                  <h3 className="text-xs font-black uppercase tracking-widest text-slate-700">{cat}</h3>
                  <span className="ml-auto text-[10px] font-bold bg-white border border-slate-200 px-2 py-0.5 rounded-full text-slate-400">
                    {groupedTmpls[cat] ? groupedTmpls[cat].length : 0} ITEMS
                  </span>
                </div>
                <div className="divide-y divide-slate-50">
                  {(!groupedTmpls[cat] || groupedTmpls[cat].length === 0) ? (
                    <div className="p-6 text-center text-xs text-slate-400 italic">Belum ada template.</div>
                  ) : (
                    groupedTmpls[cat].map(tmpl => (
                      <div key={tmpl.id} className="p-3 hover:bg-slate-50/50 transition-colors flex gap-3 items-start">
                        <div className="pt-2">
                          <input 
                            type="checkbox" 
                            className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500 cursor-pointer"
                            checked={selectedIds.includes(tmpl.id)}
                            onChange={() => toggleSelect(tmpl.id)}
                          />
                        </div>
                        <div 
                          className="flex-1 bg-slate-50 rounded-lg p-3 border border-slate-100 text-xs text-slate-700 leading-snug font-medium cursor-pointer" 
                          onClick={() => toggleSelect(tmpl.id)}
                        >
                          {tmpl.text}
                        </div>
                        <div className="flex flex-row gap-1.5 shrink-0 pt-1">
                          <button onClick={() => handleEdit(tmpl)} className="w-7 h-7 rounded-md bg-white border border-slate-200 text-slate-500 hover:text-blue-600 hover:bg-blue-50 shadow-sm transition-all focus:outline-none text-[15px]">
                            <i className="fas fa-edit"></i>
                          </button>
                          <button onClick={() => handleDelete(tmpl.id)} className="w-7 h-7 rounded-md bg-white border border-slate-200 text-slate-500 hover:text-red-500 hover:bg-red-50 shadow-sm transition-all focus:outline-none text-[15px]">
                            <i className="fas fa-trash"></i>
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <ConfirmModal 
        isOpen={confirmModal.isOpen}
        title="Hapus Template"
        message={confirmModal.id === 'bulk' ? `Yakin ingin menghapus ${selectedIds.length} template terpilih? Tindakan ini tidak bisa dibatalkan.` : "Yakin ingin menghapus template ini? Tindakan ini tidak bisa dibatalkan."}
        onConfirm={executeDelete}
        onCancel={() => setConfirmModal({ isOpen: false, id: null })}
      />
    </div>
  );
}
