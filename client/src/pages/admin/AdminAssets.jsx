import React, { useState, useEffect, useMemo } from 'react';
import { ShieldCheck, Plus, X, AlertTriangle } from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';

/**
 * Token Replacement logic (Shared/duplicated for preview)
 */
const replaceTokens = (pattern) => {
  if (!pattern) return '';
  const getInfo = (offset = 0) => {
    const target = new Date();
    target.setUTCDate(target.getUTCDate() + offset);
    const yyyy = String(target.getUTCFullYear());
    const mm = String(target.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(target.getUTCDate()).padStart(2, '0');
    return { yyyy, mm, dd, full: `${yyyy}${mm}${dd}` };
  };

  const today = getInfo(0);
  const tomorrow = getInfo(1);
  const yesterday = getInfo(-1);

  return pattern
    .replace(/{{today}}/g, today.full)
    .replace(/{{tomorrow}}/g, tomorrow.full)
    .replace(/{{yesterday}}/g, yesterday.full)
    .replace(/{{year}}/g, today.yyyy)
    .replace(/{{month}}/g, today.mm)
    .replace(/{{day}}/g, today.dd)
    .replace(/{{prevYear}}/g, yesterday.yyyy)
    .replace(/{{prevMonth}}/g, yesterday.mm);
};

const extractHostname = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim().toLowerCase();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed.includes('://') ? trimmed : `https://${trimmed}`);
    return parsed.hostname.toLowerCase();
  } catch {
    return null;
  }
};

const isHostAllowed = (hostname, allowlist) => {
  if (!hostname) return true;
  if (allowlist.length === 0) return true;
  return allowlist.some((host) => hostname === host || hostname.endsWith(`.${host}`));
};

const DEFAULT_ASSETS = [
  { label: 'Angin 3000ft', urlPattern: 'https://web-meteo.bmkg.go.id//media/data/bmkg/Angin3000ft/Streamline_{{today}}070000.jpg' },
  { label: 'Angin 3000ft (H+1)', urlPattern: 'https://web-meteo.bmkg.go.id//media/data/bmkg/Angin3000ft/Streamline_{{tomorrow}}070000.jpg' },
  { label: 'MJO Phase Diagram', urlPattern: 'https://www.bom.gov.au/clim_data/IDCKGEM000/rmm.phase.Last40days.gif' },
  { label: 'OLR Anomalies', urlPattern: 'https://ncics.org/pub/mjo/v2/map/olr.cfs.all.indonesia.1.png' },
  { label: 'SST Analysis', urlPattern: 'https://web-meteo.bmkg.go.id//media/data/bmkg/mfy/ecmwf/Analisis/sst_anal_sea_dy.png' },
  { label: 'Tekanan Udara (Isobar)', urlPattern: 'https://web-meteo.bmkg.go.id//media/data/bmkg/mfy/archive/isobar12utc/{{prevYear}}/{{prevMonth}}/{{yesterday}}-isobar12utc.png' }
];

export default function AdminAssets() {
  const [items, setItems] = useState([]);
  const [allowedHosts, setAllowedHosts] = useState([]);
  const [envAllowedHosts, setEnvAllowedHosts] = useState([]);
  const [hostInput, setHostInput] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    loadAssets();
  }, []);

  const loadAssets = async () => {
    try {
      const data = await api.getAssets();
      const loadedItems = (data.items || []).length > 0 ? data.items : DEFAULT_ASSETS;
      setItems(loadedItems);
      setAllowedHosts(Array.isArray(data.allowed_hosts) ? data.allowed_hosts : []);
      setEnvAllowedHosts(Array.isArray(data.env_allowed_hosts) ? data.env_allowed_hosts : []);
    } catch (err) {
      showToast('Gagal memuat assets: ' + err.message, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const combinedAllowedHosts = useMemo(
    () => Array.from(new Set([...envAllowedHosts, ...allowedHosts])),
    [envAllowedHosts, allowedHosts]
  );

  const handleAddItem = () => {
    setItems([...items, { label: 'Asset Baru', urlPattern: '', showOnDashboard: true }]);
  };

  const handleRemoveItem = (index) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const handleUpdateItem = (index, field, value) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    setItems(newItems);
  };

  const addHostToAllowlist = (rawHost) => {
    const normalized = extractHostname(rawHost);
    if (!normalized || !normalized.includes('.') || normalized === 'localhost' || normalized.endsWith('.localhost')) {
      showToast('Masukkan domain publik yang valid (contoh: radar.bmkg.go.id)', 'error');
      return;
    }
    if (combinedAllowedHosts.includes(normalized)) {
      showToast(`Host "${normalized}" sudah ada dalam allowlist`, 'info');
      setHostInput('');
      return;
    }
    setAllowedHosts((prev) => [...prev, normalized]);
    setHostInput('');
  };

  const handleRemoveHost = (host) => {
    setAllowedHosts((prev) => prev.filter((h) => h !== host));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await api.saveAssets({ items, allowed_hosts: allowedHosts });
      if (Array.isArray(res?.allowed_hosts)) setAllowedHosts(res.allowed_hosts);
      if (Array.isArray(res?.env_allowed_hosts)) setEnvAllowedHosts(res.env_allowed_hosts);
      showToast('Konfigurasi assets & allowlist proxy berhasil disimpan', 'success');
    } catch (err) {
      showToast('Gagal menyimpan assets: ' + err.message, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    if (window.confirm('Reset semua assets ke default BMKG?')) {
      setItems([...DEFAULT_ASSETS]);
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-[#1A499A]">
          <i className="fas fa-circle-notch fa-spin text-4xl"></i>
          <span className="text-xs font-black tracking-widest uppercase text-slate-400">Memuat Konfigurasi...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl animate-fade-in-up pb-20 space-y-6">
      <div className="bg-white rounded-2xl shadow-sm border border-[#E6E7E8] overflow-hidden">
        <div className="bg-gradient-to-r from-[#182168]/[0.04] to-white px-8 py-6 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black text-[#182168] tracking-tight">Konfigurasi Atmosfer Carousel</h2>
            <p className="text-xs text-slate-500 font-medium mt-1">
              Kelola daftar gambar di dashboard dan domain proxy yang diizinkan.
            </p>
          </div>
          <div className="flex gap-2 items-center">
            <button
              type="button"
              onClick={handleReset}
              className="px-4 py-2 text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-[#DD101A] transition-colors"
            >
              Reset Default
            </button>
            <div className="w-12 h-12 bg-[#182168] rounded-xl flex items-center justify-center text-[#FAC016] text-xl shadow-xs">
              <i className="fas fa-sliders"></i>
            </div>
          </div>
        </div>

        <div className="p-8">
          <div className="mb-6 flex gap-4 p-4 bg-[#4D99D3]/10 border border-[#4D99D3]/30 rounded-xl text-[15px] text-[#1A499A] font-medium leading-relaxed uppercase tracking-wider">
            <i className="fas fa-info-circle text-lg mt-0.5" />
            <div>
              Tag Dinamis (UTC): <code className="bg-white px-1.5 py-0.5 rounded text-[#182168] font-bold">{"{{today}}"}</code> {"(YYYYMMDD)"},
              <code className="bg-white px-1.5 py-0.5 rounded text-[#182168] font-bold ml-1">{"{{tomorrow}}"}</code>,
              <code className="bg-white px-1.5 py-0.5 rounded text-[#182168] font-bold ml-1">{"{{yesterday}}"}</code>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-8">
            {/* Proxy Allowlist Management */}
            <div className="p-5 rounded-2xl border border-[#E6E7E8] bg-slate-50/70 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#182168] text-[#8DC341] flex items-center justify-center shrink-0">
                    <ShieldCheck size={18} />
                  </div>
                  <div>
                    <h3 className="text-xs font-black text-[#182168] uppercase tracking-widest">
                      Allowlist Domain Proxy
                    </h3>
                    <p className="text-[15px] text-slate-500 font-medium">
                      Domain sumber gambar yang diizinkan dimuat melalui proxy server dashboard. Subdomain otomatis ikut diizinkan.
                    </p>
                  </div>
                </div>
              </div>

              {/* Add Host Row */}
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={hostInput}
                  onChange={(e) => setHostInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addHostToAllowlist(hostInput);
                    }
                  }}
                  placeholder="Tambah domain (misal: satelit.bmkg.go.id atau himawari8.nict.go.jp)"
                  className="flex-1 px-4 py-2.5 bg-white border border-[#E6E7E8] rounded-xl text-xs font-bold text-[#182168] outline-none focus:border-[#1A499A] transition-all"
                />
                <button
                  type="button"
                  onClick={() => addHostToAllowlist(hostInput)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1A499A] hover:bg-[#182168] text-white text-xs font-black uppercase tracking-wider transition-all active:scale-95 shrink-0"
                >
                  <Plus size={15} /> Tambah Host
                </button>
              </div>

              {/* Active Host Chips */}
              <div className="flex flex-wrap gap-2">
                {envAllowedHosts.map((host) => (
                  <span
                    key={`env-${host}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#182168]/10 border border-[#182168]/20 text-[15px] font-bold text-[#182168]"
                    title="Dikonfigurasi di file .env server"
                  >
                    <span>{host}</span>
                    <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-white text-[#1A499A]">
                      .env
                    </span>
                  </span>
                ))}

                {allowedHosts.map((host) => (
                  <span
                    key={`db-${host}`}
                    className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1.5 rounded-xl bg-[#8DC341]/15 border border-[#60A945]/30 text-[15px] font-bold text-[#182168]"
                  >
                    <span>{host}</span>
                    <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-white text-[#60A945]">
                      Admin
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveHost(host)}
                      className="w-5 h-5 rounded-lg hover:bg-[#DD101A] hover:text-white text-slate-500 flex items-center justify-center transition-colors"
                      title={`Hapus ${host}`}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}

                {combinedAllowedHosts.length === 0 && (
                  <span className="text-[15px] text-slate-400 italic">
                    Belum ada pembatasan host di konfigurasi.
                  </span>
                )}
              </div>
            </div>

            {/* Asset List */}
            <div className="space-y-4">
              {items.map((item, idx) => {
                const resolvedHost = extractHostname(replaceTokens(item.urlPattern));
                const hostAllowed = isHostAllowed(resolvedHost, combinedAllowedHosts);

                return (
                  <div key={idx} className="group bg-slate-50/50 border border-[#E6E7E8] rounded-2xl p-5 hover:border-[#4D99D3]/60 hover:bg-white transition-all shadow-sm">
                    <div className="flex flex-col lg:flex-row gap-6">
                      {/* Input Area */}
                      <div className="flex-1 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-black text-[#1A499A] uppercase tracking-widest flex items-center gap-2">
                            <i className="fas fa-hashtag"></i> Asset #{idx + 1}
                          </span>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleUpdateItem(idx, 'showOnDashboard', item.showOnDashboard === false)}
                              className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border transition-colors flex items-center gap-1.5 ${
                                item.showOnDashboard !== false
                                  ? 'bg-[#60A945]/15 text-[#60A945] border-[#60A945]/40 hover:bg-[#60A945]/25'
                                  : 'bg-slate-200/70 text-slate-500 border-slate-300 hover:bg-slate-200'
                              }`}
                              title="Atur apakah asset ini ditampilkan di carousel Dashboard"
                            >
                              <i className={`fas ${item.showOnDashboard !== false ? 'fa-eye' : 'fa-eye-slash'}`}></i>
                              {item.showOnDashboard !== false ? 'Tampil di Dashboard' : 'Disembunyikan dari Dashboard'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(idx)}
                              className="text-slate-300 hover:text-[#DD101A] transition-colors"
                            >
                              <i className="fas fa-trash-alt text-sm"></i>
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 ml-1">Label Menu</label>
                            <input
                              type="text"
                              value={item.label}
                              onChange={(e) => handleUpdateItem(idx, 'label', e.target.value)}
                              className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold focus:ring-2 focus:ring-[#4D99D3]/20 focus:border-[#1A499A] outline-none transition-all"
                              placeholder="Contoh: Angin 3000ft"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 ml-1">URL Pattern (Support Tags)</label>
                            <input
                              type="text"
                              value={item.urlPattern}
                              onChange={(e) => handleUpdateItem(idx, 'urlPattern', e.target.value)}
                              className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:ring-2 focus:ring-[#4D99D3]/20 focus:border-[#1A499A] outline-none transition-all"
                              placeholder="https://.../Streamline_{{today}}.jpg"
                            />
                          </div>
                        </div>

                        {resolvedHost && !hostAllowed && (
                          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FAC016]/15 border border-[#FAC016]/50 text-[15px] text-[#7F4924]">
                            <span className="flex items-center gap-1.5 font-semibold">
                              <AlertTriangle size={14} className="text-[#F36821] shrink-0" />
                              Host <strong className="font-black">{resolvedHost}</strong> belum ada di allowlist proxy.
                            </span>
                            <button
                              type="button"
                              onClick={() => addHostToAllowlist(resolvedHost)}
                              className="px-2.5 py-1 rounded-lg bg-[#182168] text-white text-[10px] font-black uppercase tracking-wider hover:bg-[#1A499A] transition-colors"
                            >
                              + Izinkan {resolvedHost}
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Preview Area */}
                      <div className="lg:w-64 h-32 lg:h-auto bg-slate-100 rounded-xl border border-slate-200 overflow-hidden relative flex flex-col items-center justify-center text-slate-400">
                        {item.urlPattern ? (
                          <>
                            <img
                              src={replaceTokens(item.urlPattern)}
                              alt="Preview"
                              className="w-full h-full object-contain"
                              onError={(e) => {
                                e.target.style.display = 'none';
                                e.target.nextSibling.style.display = 'flex';
                              }}
                            />
                            <div className="absolute inset-0 hidden flex-col items-center justify-center gap-1 bg-slate-50 text-[10px] font-bold uppercase tracking-widest text-slate-400 text-center px-4">
                              <i className="fas fa-unlink text-lg"></i>
                              Link Error / Pattern Salah
                            </div>
                            <div className="absolute bottom-0 inset-x-0 bg-black/50 py-1 text-[10px] font-mono text-white text-center opacity-0 group-hover:opacity-100 transition-opacity">
                              PREVIEW RESULT (UTC)
                            </div>
                          </>
                        ) : (
                          <div className="text-[10px] font-black uppercase tracking-widest italic opacity-50">No Data</div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleAddItem}
              className="w-full py-4 border-2 border-dashed border-slate-200 rounded-2xl text-slate-400 hover:border-[#4D99D3] hover:text-[#1A499A] hover:bg-[#4D99D3]/5 transition-all flex items-center justify-center gap-2 group"
            >
              <i className="fas fa-plus-circle transition-transform group-hover:rotate-180"></i>
              <span className="text-xs font-black uppercase tracking-widest">Tambah Asset Baru</span>
            </button>

            <div className="pt-8 border-t border-slate-100 flex justify-end gap-3 sticky bottom-0 bg-white py-4 z-20">
              <button
                type="submit"
                disabled={isSaving}
                className="bg-[#182168] hover:bg-[#1A499A] text-white font-black uppercase tracking-widest text-xs px-10 py-4 rounded-xl shadow-lg transition-all active:scale-95 disabled:opacity-70 disabled:active:scale-100 flex items-center gap-2"
              >
                {isSaving ? (
                  <><i className="fas fa-spinner fa-spin"></i> Menyimpan...</>
                ) : (
                  <><i className="fas fa-save"></i> Simpan Semua Perubahan</>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
