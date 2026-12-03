import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/Modals';

export default function AdminSOP() {
  const [activeTab, setActiveTab] = useState('shift_code'); // 'shift_code' | 'general'
  const [shiftCodes, setShiftCodes] = useState([]);
  const [selectedCode, setSelectedCode] = useState('FP');
  const [newCodeTask, setNewCodeTask] = useState('');
  const [savingCodeSop, setSavingCodeSop] = useState(false);

  const [sops, setSops] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({ id: null, shift: 'Pagi', task: '' });
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, id: null });
  const { showToast } = useToast();

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [data, codes] = await Promise.all([api.getAllSOPs(), api.getShiftCodes()]);
      setSops(data);
      setShiftCodes(codes || []);
    } catch (err) {
      showToast('Gagal memuat data SOP', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const activeShiftCodeObj = shiftCodes.find((c) => c.code === selectedCode) || null;

  const handleSaveShiftCodeTasks = async (nextTasks) => {
    if (!activeShiftCodeObj) return;
    setSavingCodeSop(true);
    try {
      const updated = await api.updateShiftCodeSops(activeShiftCodeObj.code, nextTasks);
      setShiftCodes((prev) => prev.map((c) => (c.code === updated.code ? updated : c)));
      showToast(`SOP untuk shift ${activeShiftCodeObj.code} disimpan`, 'success');
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan SOP shift', 'error');
    } finally {
      setSavingCodeSop(false);
    }
  };

  const handleAddCodeTask = async (e) => {
    e.preventDefault();
    const trimmed = newCodeTask.trim();
    if (!trimmed || !activeShiftCodeObj) return;
    const nextTasks = [...(activeShiftCodeObj.sop_items || []).map((i) => i.task), trimmed];
    setNewCodeTask('');
    await handleSaveShiftCodeTasks(nextTasks);
  };

  const handleDeleteCodeTask = async (idx) => {
    if (!activeShiftCodeObj) return;
    const nextTasks = (activeShiftCodeObj.sop_items || [])
      .filter((_, i) => i !== idx)
      .map((i) => i.task);
    await handleSaveShiftCodeTasks(nextTasks);
  };

  const handleEdit = (sop) => {
    setFormData({ id: sop.id, shift: sop.shift, task: sop.task });
    setIsEditing(true);
  };

  const handleDelete = async (id) => {
    setConfirmModal({ isOpen: true, id });
  };

  const executeDelete = async () => {
    const id = confirmModal.id;
    setConfirmModal({ isOpen: false, id: null });
    try {
      await api.deleteSOP(id);
      showToast('Tugas berhasil dihapus', 'success');
      loadData();
    } catch (err) {
      showToast('Gagal menghapus tugas', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (isEditing) {
        await api.updateSOP(formData.id, { shift: formData.shift, task: formData.task });
        showToast('SOP diperbarui!', 'success');
      } else {
        await api.createSOP({ shift: formData.shift, task: formData.task });
        showToast('SOP ditambahkan!', 'success');
      }
      setIsEditing(false);
      setFormData({ id: null, shift: 'Pagi', task: '' });
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan SOP', 'error');
    }
  };

  // Group by shifts
  const groupedSops = {
    'Pagi': sops.filter(s => s.shift === 'Pagi'),
    'Siang': sops.filter(s => s.shift === 'Siang'),
    'Malam': sops.filter(s => s.shift === 'Malam'),
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('shift_code')}
          className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
            activeTab === 'shift_code'
              ? 'bg-[#182168] text-white shadow-sm'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          SOP per Kode Shift (Jadwal)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('general')}
          className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
            activeTab === 'general'
              ? 'bg-[#182168] text-white shadow-sm'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          SOP Umum (Fallback Pagi/Siang/Malam)
        </button>
      </div>

      {activeTab === 'shift_code' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
            <h2 className="text-xs font-black uppercase tracking-widest text-slate-700">
              Pilih Kode Shift
            </h2>
            <div className="grid grid-cols-3 gap-2 max-h-[420px] overflow-y-auto pr-1">
              {shiftCodes.filter((c) => !c.is_protected_leave && c.code !== 'L').map((sc) => (
                <button
                  key={sc.code}
                  type="button"
                  onClick={() => setSelectedCode(sc.code)}
                  style={{
                    backgroundColor: selectedCode === sc.code ? '#182168' : sc.color_hex,
                    color: selectedCode === sc.code ? '#ffffff' : sc.text_color_hex,
                  }}
                  className={`px-2 py-2 rounded-xl border text-xs font-black transition-all ${
                    selectedCode === sc.code ? 'ring-2 ring-[#FAC016] border-[#182168]' : 'border-slate-300'
                  }`}
                  title={sc.name}
                >
                  {sc.code}
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
            {activeShiftCodeObj ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <span
                      style={{
                        backgroundColor: activeShiftCodeObj.color_hex,
                        color: activeShiftCodeObj.text_color_hex,
                      }}
                      className="inline-block px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-black mr-2"
                    >
                      {activeShiftCodeObj.code}
                    </span>
                    <span className="text-sm font-black text-[#182168]">
                      {activeShiftCodeObj.name}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-slate-500">
                    {activeShiftCodeObj.start_time ? `${activeShiftCodeObj.start_time.slice(0, 5)} - ${activeShiftCodeObj.end_time.slice(0, 5)} WITA` : '0 Jam'}
                  </span>
                </div>

                <form onSubmit={handleAddCodeTask} className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={newCodeTask}
                    onChange={(e) => setNewCodeTask(e.target.value)}
                    placeholder={`Tambah tugas SOP untuk shift ${activeShiftCodeObj.code}...`}
                    className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  <button
                    type="submit"
                    disabled={savingCodeSop}
                    className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black uppercase tracking-wider disabled:opacity-50"
                  >
                    Tambah
                  </button>
                </form>

                <ul className="divide-y divide-slate-100">
                  {(activeShiftCodeObj.sop_items || []).length === 0 ? (
                    <li className="py-8 text-center text-xs text-slate-400 italic">
                      Belum ada SOP spesifik untuk kode shift {activeShiftCodeObj.code}.
                    </li>
                  ) : (
                    (activeShiftCodeObj.sop_items || []).map((item, idx) => (
                      <li key={item.id || idx} className="py-3 flex items-center gap-3">
                        <span className="w-6 h-6 shrink-0 rounded-full bg-blue-100 text-blue-700 text-[10px] font-black flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <span className="flex-1 text-sm font-medium text-slate-700">{item.task}</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteCodeTask(idx)}
                          disabled={savingCodeSop}
                          className="w-8 h-8 rounded-lg bg-red-50 text-red-600 hover:bg-red-500 hover:text-white transition-all text-xs border border-red-100"
                        >
                          <i className="fas fa-trash"></i>
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              </>
            ) : (
              <div className="py-12 text-center text-xs text-slate-400">Pilih kode shift di sebelah kiri.</div>
            )}
          </div>
        </div>
      ) : (
      <div className="flex flex-col md:flex-row gap-6">
        {/* Form Modal/Card */}
        <div className="w-full md:w-1/3">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sticky top-24">
            <h2 className="text-sm font-black uppercase tracking-widest mb-4 flex items-center gap-2 text-slate-700">
              <i className="fas fa-tasks text-blue-500"></i>
              {isEditing ? 'Edit Tugas SOP' : 'Tambah Tugas SOP'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Shift Jaga</label>
                <select 
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none"
                  value={formData.shift}
                  onChange={(e) => setFormData({...formData, shift: e.target.value})}
                >
                  <option value="Pagi">Shift Pagi</option>
                  <option value="Siang">Shift Siang</option>
                  <option value="Malam">Shift Malam</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Deskripsi Tugas</label>
                <textarea 
                   required
                   rows="4"
                   value={formData.task}
                   onChange={e => setFormData({ ...formData, task: e.target.value })}
                   className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none resize-none"
                   placeholder="Contoh: Mengirim Prospek Cuaca ke Provinsi..."
                ></textarea>
              </div>
              
              <div className="pt-2 flex gap-2">
                <button type="submit" className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-black uppercase tracking-widest text-[10px] py-3 rounded-xl shadow-md transition-all active:scale-95">
                  <i className="fas fa-save mr-1"></i> Simpan
                </button>
                {isEditing && (
                  <button 
                    type="button" 
                    onClick={() => { setIsEditing(false); setFormData({ id: null, shift: 'Pagi', task: '' }); }}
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
        <div className="w-full md:w-2/3 space-y-6">
          {isLoading ? (
             <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-12 text-center text-slate-400">
               <i className="fas fa-circle-notch fa-spin text-2xl text-blue-500 mb-3" /><br/>
               Memuat Standar Operasional Prosedur...
             </div>
          ) : (
            Object.keys(groupedSops).map(shift => (
              <div key={shift} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="bg-slate-50 px-6 py-3 border-b border-slate-100">
                  <h3 className="text-xs font-black uppercase tracking-widest text-slate-700 flex items-center gap-2">
                    <i className="fas fa-clock text-blue-500"></i> SHIFT {shift.toUpperCase()}
                  </h3>
                </div>
                <ul className="divide-y divide-slate-50">
                  {groupedSops[shift].length === 0 ? (
                    <li className="p-6 text-center text-xs text-slate-400 italic">Belum ada tugas untuk shift ini.</li>
                  ) : (
                    groupedSops[shift].map((sop, idx) => (
                      <li key={sop.id} className="p-4 hover:bg-blue-50/50 transition-colors flex items-start gap-4">
                        <span className="w-6 h-6 shrink-0 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center text-[10px] font-black">{idx + 1}</span>
                        <p className="flex-1 text-sm font-medium text-slate-700 mt-0.5">{sop.task}</p>
                        <div className="flex gap-2 shrink-0">
                          <button onClick={() => handleEdit(sop)} className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 hover:bg-amber-500 hover:text-white transition-all text-xs border border-amber-100 shadow-sm">
                            <i className="fas fa-edit"></i>
                          </button>
                          <button onClick={() => handleDelete(sop.id)} className="w-8 h-8 rounded-lg bg-red-50 text-red-600 hover:bg-red-500 hover:text-white transition-all text-xs border border-red-100 shadow-sm">
                            <i className="fas fa-trash"></i>
                          </button>
                        </div>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            ))
          )}
        </div>
      </div>
      )}

      <ConfirmModal 
        isOpen={confirmModal.isOpen}
        title="Hapus Titik SOP"
        message="Yakin ingin menghapus tugas ini dari SOP? Tindakan ini bersifat permanen."
        onConfirm={executeDelete}
        onCancel={() => setConfirmModal({ isOpen: false, id: null })}
      />
    </div>
  );
}
