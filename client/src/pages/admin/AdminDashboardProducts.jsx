import React, { useState, useEffect } from 'react';
import { LayoutGrid, Save, RotateCcw } from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { MAIN_PRODUCTS, OTHER_PRODUCTS } from '../../components/layout/navConfig';

const DEFAULT_IDS = ['harian', 'mingguan', 'bandara', 'flight'];

export default function AdminDashboardProducts() {
  const [visibleIds, setVisibleIds] = useState(DEFAULT_IDS);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    const loadConfig = async () => {
      try {
        const res = await api.getDashboardProducts();
        if (res?.data?.visibleIds) {
          setVisibleIds(res.data.visibleIds);
        }
      } catch (err) {
        showToast('Gagal memuat konfigurasi produk dashboard', 'error');
      } finally {
        setIsLoading(false);
      }
    };
    loadConfig();
  }, [showToast]);

  const toggleProduct = (id) => {
    setVisibleIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await api.saveDashboardProducts({ visibleIds });
      showToast('Konfigurasi produk dashboard berhasil disimpan!', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan konfigurasi', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    setVisibleIds(DEFAULT_IDS);
  };

  const renderGroup = (title, badgeColor, items) => (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <h3 className="text-xs font-black uppercase tracking-widest text-[#182168] flex items-center gap-2">
          <span className={`w-2.5 h-2.5 rounded-full ${badgeColor}`} />
          {title}
        </h3>
        <span className="text-[10px] font-bold text-slate-400">
          {items.filter((i) => visibleIds.includes(i.id)).length} / {items.length} Aktif
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {items.map((item) => {
          const Icon = item.icon;
          const active = visibleIds.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => toggleProduct(item.id)}
              className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border text-left transition-all ${
                active
                  ? 'bg-[#1A499A]/5 border-[#1A499A]/40 shadow-xs'
                  : 'bg-slate-50/70 border-slate-200 opacity-75 hover:opacity-100'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    active ? 'bg-[#1A499A] text-white' : 'bg-slate-200 text-slate-500'
                  }`}
                >
                  <Icon size={17} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black text-[#182168] truncate">{item.label}</p>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate">
                    {item.implemented ? 'Aktif' : 'Under Construction'}
                  </p>
                </div>
              </div>

              <div
                className={`w-10 h-5 rounded-full transition-colors relative shrink-0 ${
                  active ? 'bg-[#60A945]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-all ${
                    active ? 'left-5' : 'left-0.5'
                  }`}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  if (isLoading) {
    return (
      <div className="py-12 text-center text-xs text-slate-400 italic">
        <i className="fas fa-circle-notch fa-spin text-blue-500 text-2xl mb-2" /><br />
        Memuat konfigurasi produk dashboard...
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in-up">
      {/* Header Actions */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#1A499A]/10 text-[#1A499A] flex items-center justify-center shrink-0">
            <LayoutGrid size={20} />
          </div>
          <div>
            <h2 className="text-sm font-black uppercase tracking-widest text-[#182168]">
              Kontrol Prioritas & Status Produk
            </h2>
            <p className="text-xs text-slate-500">
              Pilih produk yang ingin ditampilkan pada section <strong>Prioritas & Status Produk</strong> di Dashboard.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 transition-all"
          >
            <RotateCcw size={13} /> Default
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="px-5 py-2.5 rounded-xl bg-[#1A499A] hover:bg-[#182168] text-white text-[10px] font-black uppercase tracking-widest shadow-md flex items-center gap-1.5 transition-all disabled:opacity-60"
          >
            <Save size={13} /> {isSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
          </button>
        </div>
      </div>

      {renderGroup('Produk Utama', 'bg-[#1A499A]', MAIN_PRODUCTS)}
      {renderGroup('Produk Lainnya', 'bg-[#60A945]', OTHER_PRODUCTS)}
    </div>
  );
}
