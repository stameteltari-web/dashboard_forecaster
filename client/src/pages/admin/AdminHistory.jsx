import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/Modals';

export default function AdminHistory() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, row: null });
  const { showToast } = useToast();

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.getDashboardData();
      setData(res);
    } catch (e) {
      console.error(e);
      showToast('Gagal memuat history data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleDeleteRequest = (row) => {
    setConfirmModal({ isOpen: true, row });
  };

  const handleUpdateQC = async (row, newStatus) => {
    try {
      await api.updateQCStatus(row.tglId, newStatus, row.type);
      showToast(`QC status ${row.tglId} diperbarui!`, 'success');
      await loadData();
    } catch (e) {
      showToast('Gagal update QC: ' + e.message, 'error');
    }
  };

  const handleUpdateSosmed = async (row, newStatus) => {
    try {
      await api.updateSosmedStatus(row.tglId, newStatus, row.type);
      showToast(`Sosmed status ${row.tglId} diperbarui!`, 'success');
      await loadData();
    } catch (e) {
      showToast('Gagal update Sosmed: ' + e.message, 'error');
    }
  };

  const executeDelete = async () => {
    const row = confirmModal.row;
    setConfirmModal({ isOpen: false, row: null });
    setLoading(true);
    try {
      const targetId = row.type === 'aerodrome' || row.type === 'flight' ? row.recordId : row.tglId;
      await api.deleteHistory(targetId, row.type);
      showToast(`History ${row.subType || row.type.toUpperCase()} (${row.tglId}) berhasil dihapus!`, 'success');
      await loadData();
    } catch (e) {
      showToast('Gagal menghapus history: ' + e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="bg-blue-50 border border-blue-100 p-4 rounded-xl text-[15px] text-blue-700 font-medium flex items-start gap-3 shadow-sm mb-6">
        <i className="fas fa-exclamation-triangle text-lg mt-0.5" />
        <p className="leading-relaxed">
          <b>Panel Penghapusan History</b>. Hati-hati! Menghapus data dari panel ini akan menghapus record secara permanen dari database. 
          Gunakan fitur ini hanya jika ada kesalahan fatal data yang tidak bisa diperbaiki melalui tombol edit.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-50 flex justify-between items-center bg-slate-50/50">
          <h2 className="text-xs font-black text-slate-700 uppercase tracking-widest flex items-center gap-2">
            <i className="fas fa-trash-alt text-red-500" /> Manajemen Penghapusan Produk
          </h2>
          <button 
            onClick={loadData}
            className="w-8 h-8 rounded-full bg-white border shadow-sm flex items-center justify-center text-slate-400 hover:text-blue-600 transition"
          >
            <i className={`fas fa-sync-alt ${loading ? 'animate-spin text-blue-500' : ''}`} />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-slate-100 text-slate-500 uppercase font-black text-[10px] tracking-widest">
              <tr>
                <th className="py-3 px-5">Tgl Peringatan</th>
                <th className="py-3 px-5">Pembuat</th>
                <th className="py-3 px-5 text-center">Tipe Form</th>
                <th className="py-3 px-5 text-center">Status QC</th>
                <th className="py-3 px-5 text-center">Status Sosmed</th>
                <th className="py-3 px-5 text-center">Tindakan Bahaya</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {data.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-xs text-slate-400 italic">
                    {loading ? 'Memuat data...' : 'Belum ada data produksi apapun.'}
                  </td>
                </tr>
              ) : (
                data.map((row, i) => (
                  <tr key={`${i}-${row.tglId}`} className="hover:bg-red-50/30 transition">
                    <td className="py-3 px-5 font-bold text-[15px] text-slate-700">
                      {row.tglId}
                    </td>
                    <td className="py-3 px-5 text-[10px] font-medium text-slate-600">
                      {row.forecaster}
                    </td>
                    <td className="py-3 px-5 text-center">
                      <span className={`text-[10px] font-black tracking-widest px-2 py-1 rounded border ${
                        row.type === 'harian' 
                          ? 'bg-blue-50 text-blue-600 border-blue-200' 
                          : row.type === 'aerodrome'
                            ? 'bg-orange-50 text-orange-600 border-orange-200'
                            : 'bg-indigo-50 text-indigo-600 border-indigo-200'
                      }`}>
                        {(row.subType || row.type).toUpperCase()}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-center">
                      {(row.type === 'aerodrome' || row.type === 'flight') ? (
                        <span className="text-[10px] font-bold px-2 py-1 rounded bg-slate-100 text-slate-600">
                          {row.lifecycleStatus}
                        </span>
                      ) : (
                       <select 
                          value={row.statusQC} 
                          onChange={(e) => handleUpdateQC(row, e.target.value)}
                          className={`text-[10px] font-bold px-2 py-1 rounded border outline-hidden cursor-pointer transition-all ${
                            row.statusQC === 'QC PASS' 
                              ? 'bg-emerald-50 text-emerald-600 border-emerald-100'
                              : 'bg-amber-50 text-amber-600 border-amber-100'
                          }`}
                       >
                          <option value="NEED QC">NEED QC</option>
                          <option value="WAITING">WAITING</option>
                          <option value="QC PASS">QC PASS</option>
                          <option value="REVISI">REVISI</option>
                       </select>
                      )}
                    </td>
                    <td className="py-3 px-5 text-center">
                      {(row.type === 'aerodrome' || row.type === 'flight') ? (
                        <span className="text-[10px] text-slate-400">-</span>
                      ) : (
                       <select 
                          value={row.statusSosmed} 
                          onChange={(e) => handleUpdateSosmed(row, e.target.value)}
                          className="text-[10px] font-bold px-2 py-1 rounded border border-slate-200 bg-white text-slate-500 outline-hidden cursor-pointer hover:border-blue-300 transition-all"
                       >
                          <option value="Belum Terkirim">Belum Terkirim</option>
                          <option value="On Process">On Process</option>
                          <option value="Ready for QC">Ready for QC</option>
                          <option value="Sending">Sending</option>
                          <option value="Terkirim">Terkirim</option>
                          <option value="ERROR">ERROR</option>
                       </select>
                      )}
                    </td>
                    <td className="py-3 px-5 text-center">
                       <button 
                         onClick={() => handleDeleteRequest(row)}
                         className="bg-white text-red-500 hover:bg-red-500 hover:text-white border border-red-100 rounded-lg px-3 py-1.5 text-[10px] font-black uppercase tracking-tighter transition-all flex items-center justify-center gap-1.5 mx-auto shadow-sm active:scale-95"
                       >
                         <i className="fas fa-trash-alt" /> Hapus Permanen
                       </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal 
        isOpen={confirmModal.isOpen}
        title="HAPUS PERMANEN"
        message={`Yakin ingin menghapus ${confirmModal.row?.type.toUpperCase()} tanggal ${confirmModal.row?.tglId}? Tindakan ini TIDAK bisa dibatalkan!`}
        onConfirm={executeDelete}
        onCancel={() => setConfirmModal({ isOpen: false, row: null })}
        confirmText="YA, Hapus Sekarang"
        type="danger"
      />
    </div>
  );
}
