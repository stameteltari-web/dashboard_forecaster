import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/Modals';

export default function AdminWebhooks() {
  const [webhooks, setWebhooks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({ id: null, name: '', url: '', status: 'active' });
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, id: null });
  const [flightDefaults, setFlightDefaults] = useState({
    default_flight_number: '',
    default_route_from: '',
    n8n_taf_metar_webhook_url: '',
    n8n_sigmet_webhook_url: '',
    icao_barat: '',
    icao_timur: '',
    asset_configs: [],
  });
  const [defaultAssetConfigsSnapshot, setDefaultAssetConfigsSnapshot] = useState([]);
  const [savingFlightDefaults, setSavingFlightDefaults] = useState(false);
  const { showToast } = useToast();

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [data, fdRes] = await Promise.all([
        api.getWebhooks(),
        api.getFlightDocDefaults().catch(() => null),
      ]);
      setWebhooks(data);
      if (fdRes?.settings) {
        const loadedAssets = Array.isArray(fdRes.settings.asset_configs) ? fdRes.settings.asset_configs : [];
        setFlightDefaults({
          default_flight_number: fdRes.settings.default_flight_number || '',
          default_route_from: fdRes.settings.default_route_from || '',
          n8n_taf_metar_webhook_url: fdRes.settings.n8n_taf_metar_webhook_url || '',
          n8n_sigmet_webhook_url: fdRes.settings.n8n_sigmet_webhook_url || '',
          icao_barat: fdRes.settings.icao_barat || '',
          icao_timur: fdRes.settings.icao_timur || '',
          asset_configs: loadedAssets,
        });
        if (defaultAssetConfigsSnapshot.length === 0 && loadedAssets.length > 0) {
          setDefaultAssetConfigsSnapshot(loadedAssets);
        }
      }
    } catch (err) {
      showToast('Gagal memuat data webhooks', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveFlightDefaults = async (e) => {
    e.preventDefault();
    setSavingFlightDefaults(true);
    try {
      await api.updateFlightDocDefaults(flightDefaults);
      showToast('Pengaturan default Flight Document disimpan!', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan pengaturan Flight Document', 'error');
    } finally {
      setSavingFlightDefaults(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleEdit = (webhook) => {
    setFormData({ id: webhook.id, name: webhook.name, url: webhook.url, status: webhook.status });
    setIsEditing(true);
  };

  const handleDelete = async (id) => {
    setConfirmModal({ isOpen: true, id });
  };

  const executeDelete = async () => {
    const id = confirmModal.id;
    setConfirmModal({ isOpen: false, id: null });
    try {
      await api.deleteWebhook(id);
      showToast('Webhook berhasil dihapus', 'success');
      loadData();
    } catch (err) {
      showToast('Gagal menghapus webhook', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (isEditing) {
        await api.updateWebhook(formData.id, { name: formData.name, url: formData.url, status: formData.status });
        showToast('Webhook diperbarui!', 'success');
      } else {
        await api.createWebhook({ name: formData.name, url: formData.url, status: formData.status });
        showToast('Webhook ditambahkan!', 'success');
      }
      setIsEditing(false);
      setFormData({ id: null, name: '', url: '', status: 'active' });
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan webhook', 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="flex flex-col md:flex-row gap-6">
        {/* Form Modal/Card */}
        <div className="w-full md:w-1/3">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sticky top-24">
            <h2 className="text-sm font-black uppercase tracking-widest mb-4 flex items-center gap-2 text-slate-700">
              <i className="fas fa-link text-blue-500"></i>
              {isEditing ? 'Edit Webhook' : 'Tambah Webhook Baru'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Nama Webhook</label>
                <input 
                   required
                   type="text" 
                   value={formData.name}
                   onChange={e => setFormData({ ...formData, name: e.target.value })}
                   className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none"
                   placeholder="Contoh: Group WhatsApp Staklim"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">URL Endpoint</label>
                <input 
                   required
                   type="url" 
                   value={formData.url}
                   onChange={e => setFormData({ ...formData, url: e.target.value })}
                   className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none"
                   placeholder="https://..."
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Status</label>
                <select 
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none"
                  value={formData.status}
                  onChange={(e) => setFormData({...formData, status: e.target.value})}
                >
                  <option value="active">Aktif</option>
                  <option value="inactive">Non-Aktif</option>
                </select>
              </div>
              
              <div className="pt-2 flex gap-2">
                <button type="submit" className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-black uppercase tracking-widest text-[10px] py-3 rounded-xl shadow-md transition-all active:scale-95">
                  <i className="fas fa-save mr-1"></i> Simpan
                </button>
                {isEditing && (
                  <button 
                    type="button" 
                    onClick={() => { setIsEditing(false); setFormData({ id: null, name: '', url: '', status: 'active' }); }}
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
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-slate-50 text-slate-500 uppercase font-black text-[10px] tracking-widest">
                <tr>
                  <th className="py-4 px-6 border-b border-slate-100 w-1/3">Detail Webhook</th>
                  <th className="py-4 px-6 border-b border-slate-100 w-1/2">URL</th>
                  <th className="py-4 px-6 border-b border-slate-100 text-right w-1/6">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan="3" className="py-8 text-center text-xs text-slate-400 italic">
                       <i className="fas fa-circle-notch fa-spin text-blue-500 text-xl mb-2" /><br/>
                       Memuat data...
                    </td>
                  </tr>
                ) : webhooks.length === 0 ? (
                  <tr>
                    <td colSpan="3" className="py-8 text-center text-xs text-slate-400 italic">
                      Belum ada data webhook dikonfigurasi.
                    </td>
                  </tr>
                ) : webhooks.map(wh => (
                  <tr key={wh.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-4 px-6">
                       <div className="font-bold text-slate-700 text-sm whitespace-normal">{wh.name}</div>
                       <div className="mt-1">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black tracking-widest uppercase ${wh.status === 'active' ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
                            {wh.status}
                          </span>
                       </div>
                    </td>
                    <td className="py-4 px-6">
                       <div className="max-w-[200px] sm:max-w-xs overflow-hidden text-ellipsis bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 font-mono text-[10px] text-slate-600 cursor-pointer hover:bg-slate-200" title={wh.url}>
                         {wh.url}
                       </div>
                    </td>
                    <td className="py-4 px-6 text-right space-x-2">
                       <button onClick={() => handleEdit(wh)} className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 hover:bg-amber-500 hover:text-white transition-all text-xs border border-amber-100 shadow-sm">
                         <i className="fas fa-edit"></i>
                       </button>
                       <button onClick={() => handleDelete(wh.id)} className="w-8 h-8 rounded-lg bg-red-50 text-red-600 hover:bg-red-500 hover:text-white transition-all text-xs border border-red-100 shadow-sm">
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

      {/* Flight Document Defaults & n8n Endpoints */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <h2 className="text-sm font-black uppercase tracking-widest mb-4 flex items-center gap-2 text-slate-700">
          <i className="fas fa-plane-departure text-emerald-600"></i>
          Default & Webhook Flight Document
        </h2>
        <form onSubmit={handleSaveFlightDefaults} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Default Flight Number</label>
            <textarea
              rows={2}
              value={flightDefaults.default_flight_number}
              onChange={(e) => setFlightDefaults({ ...flightDefaults, default_flight_number: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-mono"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Default Route From</label>
            <input
              type="text"
              value={flightDefaults.default_route_from}
              onChange={(e) => setFlightDefaults({ ...flightDefaults, default_route_from: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Webhook n8n TAF & METAR</label>
            <input
              type="url"
              value={flightDefaults.n8n_taf_metar_webhook_url}
              onChange={(e) => setFlightDefaults({ ...flightDefaults, n8n_taf_metar_webhook_url: e.target.value })}
              placeholder="https://n8n.../webhook/taf-metar"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Webhook n8n SIGMET</label>
            <input
              type="url"
              value={flightDefaults.n8n_sigmet_webhook_url}
              onChange={(e) => setFlightDefaults({ ...flightDefaults, n8n_sigmet_webhook_url: e.target.value })}
              placeholder="https://n8n.../webhook/sigmet"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Daftar ICAO Barat (pisahkan koma)</label>
            <input
              type="text"
              value={flightDefaults.icao_barat}
              onChange={(e) => setFlightDefaults({ ...flightDefaults, icao_barat: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">Daftar ICAO Timur (pisahkan koma)</label>
            <input
              type="text"
              value={flightDefaults.icao_timur}
              onChange={(e) => setFlightDefaults({ ...flightDefaults, icao_timur: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-mono"
            />
          </div>

          {/* Konfigurasi URL & Otomatisasi Asset Citra / Chart */}
          <div className="md:col-span-2 pt-4 border-t border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
                  Konfigurasi URL & Otomatisasi Asset Citra/Chart ({flightDefaults.asset_configs.length} Asset)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Atur URL statis/template, aturan SIGWX BMKG (03→06, 21→00+1h), atau BOM Increment (+1 pada jam UTC tertentu).
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = flightDefaults.asset_configs.length + 1;
                    setFlightDefaults({
                      ...flightDefaults,
                      asset_configs: [
                        ...flightDefaults.asset_configs,
                        {
                          key: `custom_asset_${Date.now()}`,
                          label: `ASSET ${nextIdx}`,
                          mode: 'static',
                          urlTemplate: '',
                          enabled: true,
                        },
                      ],
                    });
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-[11px] font-bold hover:bg-slate-50"
                >
                  + Tambah Asset
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await api.updateFlightDocDefaults({ ...flightDefaults, asset_configs: [] });
                    await loadData();
                    showToast('Konfigurasi asset direset ke 13 default', 'info');
                  }}
                  className="px-3 py-1.5 rounded-lg border border-amber-300 text-amber-700 bg-amber-50 text-[11px] font-bold hover:bg-amber-100"
                >
                  Reset 13 Default
                </button>
              </div>
            </div>

            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {flightDefaults.asset_configs.map((cfg, idx) => {
                const updateCfg = (patch) => {
                  const next = flightDefaults.asset_configs.map((item, i) =>
                    i === idx ? { ...item, ...patch } : item
                  );
                  setFlightDefaults({ ...flightDefaults, asset_configs: next });
                };
                return (
                  <div key={cfg.key || idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cfg.enabled !== false}
                          onChange={(e) => updateCfg({ enabled: e.target.checked })}
                          className="rounded border-slate-300"
                        />
                        Aktif
                      </label>
                      <input
                        type="text"
                        value={cfg.label || ''}
                        onChange={(e) => updateCfg({ label: e.target.value })}
                        placeholder="Label Asset"
                        className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-800"
                      />
                      <select
                        value={cfg.mode || 'static'}
                        onChange={(e) => updateCfg({ mode: e.target.value })}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                      >
                        <option value="static">Static / Token ({'{YYYYMMDD}'}, {'{HH}'})</option>
                        <option value="sigwx_bmkg">SIGWX BMKG (03→06, 21→00+1h)</option>
                        <option value="bom_increment">BOM Increment (+1 jam tertentu)</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          setFlightDefaults({
                            ...flightDefaults,
                            asset_configs: flightDefaults.asset_configs.filter((_, i) => i !== idx),
                          });
                        }}
                        className="px-2 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 text-xs"
                        title="Hapus Asset"
                      >
                        <i className="fas fa-trash"></i>
                      </button>
                    </div>

                    {cfg.mode === 'bom_increment' ? (
                      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                        <input
                          type="text"
                          value={cfg.baseUrl || ''}
                          onChange={(e) => updateCfg({ baseUrl: e.target.value })}
                          placeholder="Base URL"
                          className="col-span-2 sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-mono"
                        />
                        <input
                          type="text"
                          value={cfg.prefix || ''}
                          onChange={(e) => updateCfg({ prefix: e.target.value })}
                          placeholder="Prefix (IDX/IDY)"
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-mono"
                        />
                        <input
                          type="text"
                          value={cfg.digits || ''}
                          onChange={(e) => updateCfg({ digits: e.target.value })}
                          placeholder="Digits (0166)"
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-mono"
                        />
                        <input
                          type="text"
                          value={cfg.ext || '.png'}
                          onChange={(e) => updateCfg({ ext: e.target.value })}
                          placeholder="Ext (.png)"
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-mono"
                        />
                        <input
                          type="text"
                          value={Array.isArray(cfg.incrementHours) ? cfg.incrementHours.join(',') : '03,06'}
                          onChange={(e) =>
                            updateCfg({
                              incrementHours: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                            })
                          }
                          placeholder="Jam +1 (03,06)"
                          title="Jam UTC yang mendapat +1 (pisahkan koma)"
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-mono"
                        />
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={cfg.urlTemplate || cfg.url || ''}
                        onChange={(e) => updateCfg({ urlTemplate: e.target.value })}
                        placeholder="https://..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-mono"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="md:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={savingFlightDefaults}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50"
            >
              {savingFlightDefaults ? 'Menyimpan...' : 'Simpan Pengaturan Flight Document'}
            </button>
          </div>
        </form>
      </div>

      <ConfirmModal 
        isOpen={confirmModal.isOpen}
        title="Hapus Webhook"
        message="Yakin ingin menghapus webhook ini? Integrasi otomatis ke URL ini akan terhenti."
        onConfirm={executeDelete}
        onCancel={() => setConfirmModal({ isOpen: false, id: null })}
      />
    </div>
  );
}
