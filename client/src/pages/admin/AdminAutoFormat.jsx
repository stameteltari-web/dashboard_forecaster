import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/Modals';

const FORM_TARGETS = [
  { id: 'harian', label: 'Harian' },
  { id: 'mingguan', label: 'Mingguan' },
  { id: 'bandara', label: 'Bandara' },
  { id: 'aerodrome', label: 'Aerodrome' },
  { id: 'flight', label: 'Flight Doc' },
];

const DEFAULT_APPLIED = FORM_TARGETS.map((f) => f.id);

export default function AdminAutoFormat() {
  const [rules, setRules] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({ id: null, word: '', format_type: 'bold', applied_forms: DEFAULT_APPLIED });
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, id: null });
  const { showToast } = useToast();

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await api.getAutoFormats();
      setRules(data);
    } catch (err) {
      showToast('Gagal memuat data auto format', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleEdit = (rule) => {
    setFormData({
      id: rule.id,
      word: rule.word,
      format_type: rule.format_type,
      applied_forms: Array.isArray(rule.applied_forms) && rule.applied_forms.length > 0 ? rule.applied_forms : DEFAULT_APPLIED,
    });
    setIsEditing(true);
  };

  const toggleFormTarget = (formId) => {
    setFormData((prev) => {
      const current = prev.applied_forms || [];
      const next = current.includes(formId) ? current.filter((f) => f !== formId) : [...current, formId];
      return { ...prev, applied_forms: next };
    });
  };

  const handleDelete = async (id) => {
    setConfirmModal({ isOpen: true, id });
  };

  const executeDelete = async () => {
    const id = confirmModal.id;
    setConfirmModal({ isOpen: false, id: null });
    try {
      await api.deleteAutoFormat(id);
      showToast('Rule berhasil dihapus', 'success');
      loadData();
    } catch (err) {
      showToast('Gagal menghapus rule', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        word: formData.word,
        format_type: formData.format_type,
        applied_forms: formData.applied_forms?.length ? formData.applied_forms : DEFAULT_APPLIED,
      };
      if (isEditing) {
        await api.updateAutoFormat(formData.id, payload);
        showToast('Rule diperbarui!', 'success');
      } else {
        await api.createAutoFormat(payload);
        showToast('Rule ditambahkan!', 'success');
      }
      setIsEditing(false);
      setFormData({ id: null, word: '', format_type: 'bold', applied_forms: DEFAULT_APPLIED });
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan rule', 'error');
    }
  };

  const getFormatStyle = (type) => {
    switch (type) {
      case 'bold': return 'font-black';
      case 'italic': return 'italic';
      case 'underline': return 'underline decoration-2 underline-offset-2';
      default: return '';
    }
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="flex flex-col md:flex-row gap-6">
        {/* Form Modal/Card */}
        <div className="w-full md:w-1/3">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sticky top-24">
            <h2 className="text-sm font-black uppercase tracking-widest mb-4 flex items-center gap-2 text-slate-700">
              <i className="fas fa-magic text-blue-500"></i>
              {isEditing ? 'Edit Rule Auto-Format' : 'Tambah Rule Auto-Format'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Kata / Frasa Target</label>
                <input 
                   required
                   type="text" 
                   value={formData.word}
                   onChange={e => setFormData({ ...formData, word: e.target.value })}
                   className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none"
                   placeholder="Contoh: Hujan Sedang"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Tipe Format</label>
                <select 
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none"
                  value={formData.format_type}
                  onChange={(e) => setFormData({...formData, format_type: e.target.value})}
                >
                  <option value="bold">Cetak Tebal (Bold)</option>
                  <option value="italic">Cetak Miring (Italic)</option>
                  <option value="underline">Garis Bawah (Underline)</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">
                  Terapkan pada Form (Otomatis sebelum PDF dibuat)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {FORM_TARGETS.map((ft) => {
                    const active = (formData.applied_forms || []).includes(ft.id);
                    return (
                      <button
                        key={ft.id}
                        type="button"
                        onClick={() => toggleFormTarget(ft.id)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition ${
                          active
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 text-slate-500 border-slate-200'
                        }`}
                      >
                        {ft.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              
              <div className="pt-2 flex gap-2">
                <button type="submit" className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-black uppercase tracking-widest text-[10px] py-3 rounded-xl shadow-md transition-all active:scale-95">
                  <i className="fas fa-save mr-1"></i> Simpan
                </button>
                {isEditing && (
                  <button 
                    type="button" 
                    onClick={() => { setIsEditing(false); setFormData({ id: null, word: '', format_type: 'bold', applied_forms: DEFAULT_APPLIED }); }}
                    className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-black uppercase tracking-widest text-[10px] py-3 rounded-xl transition-all active:scale-95"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>

        {/* Table View Component */}
        <div className="w-full md:w-2/3">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
            <div className="bg-gradient-to-r from-slate-50 to-white px-6 py-4 border-b border-slate-100">
               <h3 className="text-xs font-black uppercase tracking-widest text-slate-700">Daftar Rules</h3>
               <p className="text-[10px] text-slate-500 font-medium mt-0.5">Rules otomatis diterapkan sebelum PDF di-generate pada form yang dipilih.</p>
            </div>
            
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-slate-50 text-slate-500 uppercase font-black text-[10px] tracking-widest hidden md:table-header-group">
                <tr>
                  <th className="py-4 px-6 border-b border-slate-100">Kata Target</th>
                  <th className="py-4 px-6 border-b border-slate-100">Tipe Format</th>
                  <th className="py-4 px-6 border-b border-slate-100">Form Target</th>
                  <th className="py-4 px-6 border-b border-slate-100">Pratinjau</th>
                  <th className="py-4 px-6 border-b border-slate-100 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan="4" className="py-8 text-center text-xs text-slate-400 italic">
                       <i className="fas fa-circle-notch fa-spin text-blue-500 text-xl mb-2" /><br/>
                       Memuat rule...
                    </td>
                  </tr>
                ) : rules.length === 0 ? (
                  <tr>
                    <td colSpan="4" className="py-8 text-center text-xs text-slate-400 italic">
                      Belum ada auto-format rule dikonfigurasi.
                    </td>
                  </tr>
                ) : rules.map(rule => (
                  <tr key={rule.id} className="hover:bg-slate-50 transition-colors flex flex-col md:table-row py-4 md:py-0">
                    <td className="px-6 py-2 md:py-4">
                       <span className="md:hidden text-[10px] font-black uppercase text-slate-400 mr-2">Target:</span>
                       <span className="font-bold text-slate-700 text-sm whitespace-normal">{rule.word}</span>
                    </td>
                    <td className="px-6 py-2 md:py-4">
                       <span className="md:hidden text-[10px] font-black uppercase text-slate-400 mr-2">Tipe:</span>
                       <span className={`px-2 py-0.5 rounded text-[10px] font-black tracking-widest uppercase bg-blue-50 text-blue-600`}>
                         {rule.format_type}
                       </span>
                    </td>
                    <td className="px-6 py-2 md:py-4 whitespace-normal">
                      <div className="flex flex-wrap gap-1">
                        {(Array.isArray(rule.applied_forms) && rule.applied_forms.length > 0 ? rule.applied_forms : DEFAULT_APPLIED).map((fid) => (
                          <span key={fid} className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px] font-bold uppercase">
                            {fid}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-2 md:py-4">
                      <span className="md:hidden text-[10px] font-black uppercase text-slate-400 mr-2">Preview:</span>
                      <span className={`text-slate-800 ${getFormatStyle(rule.format_type)}`}>{rule.word}</span>
                    </td>
                    <td className="px-6 py-2 md:py-4 text-left md:text-right space-x-2 mt-2 md:mt-0">
                       <button onClick={() => handleEdit(rule)} className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 hover:bg-amber-500 hover:text-white transition-all text-xs border border-amber-100 shadow-sm">
                         <i className="fas fa-edit"></i>
                       </button>
                       <button onClick={() => handleDelete(rule.id)} className="w-8 h-8 rounded-lg bg-red-50 text-red-600 hover:bg-red-500 hover:text-white transition-all text-xs border border-red-100 shadow-sm">
                         <i className="fas fa-trash"></i>
                       </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <ConfirmModal 
        isOpen={confirmModal.isOpen}
        title="Hapus Rule"
        message="Yakin ingin menghapus rule auto-format ini? Tindakan ini tidak bisa dibatalkan."
        onConfirm={executeDelete}
        onCancel={() => setConfirmModal({ isOpen: false, id: null })}
      />
    </div>
  );
}
