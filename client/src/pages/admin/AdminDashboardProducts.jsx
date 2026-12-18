import React, { useState, useEffect, useCallback } from 'react';
import {
  LayoutGrid,
  Save,
  RotateCcw,
  UserCheck,
  FileCode2,
  Webhook,
  Image as ImageIcon,
  LayoutTemplate,
  Sparkles,
  Play,
  Plus,
  Trash2,
  Eye,
  Code2,
  Settings,
  ArrowLeft,
} from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { MAIN_PRODUCTS, OTHER_PRODUCTS, DATABASE_NAV } from '../../components/layout/navConfig';
import AdminTemplates from './AdminTemplates';
import AdminInfographics from './AdminInfographics';
import NowcastingSettingsPanel from '../../components/admin/NowcastingSettingsPanel';
import LewotobiSettingsPanel from '../../components/admin/LewotobiSettingsPanel';
import PhenomenonRulesPanel from '../../components/admin/PhenomenonRulesPanel';
import SosmedCaptionSettings from '../../components/admin/SosmedCaptionSettings';

const DEFAULT_IDS = ['harian', 'mingguan', 'bandara', 'aerodrome', 'lewotobi', 'flight', 'nowcasting'];

const CONFIGURABLE_FORMS = [
  { id: 'harian', label: 'Peringatan Dini Harian', ejsFile: 'harian.ejs' },
  { id: 'mingguan', label: 'Prospek Mingguan', ejsFile: 'mingguan.ejs' },
  { id: 'bandara', label: 'Peringatan Bandara', ejsFile: '' },
  { id: 'aerodrome', label: 'Aerodrome & WS Warning', ejsFile: 'aerodrome-warning.ejs' },
  { id: 'lewotobi', label: 'Info Cuaca Lewotobi', ejsFile: '' },
  { id: 'flight', label: 'Flight Document', ejsFile: 'flight-doc.ejs' },
  { id: 'nowcasting', label: 'Nowcasting (Perban 9)', ejsFile: '' },
];

// Form yang slide Dinamika/Berita Atmosfer-nya memakai gambar fenomena (aturan bisa diatur admin).
const PHENOMENON_FORMS = ['harian', 'mingguan'];

const CONFIG_TABS = [
  { id: 'general', label: 'Verifikator & Umum', icon: UserCheck },
  { id: 'pdf_ejs', label: 'Dokumen PDF (EJS)', icon: FileCode2 },
  { id: 'infographics', label: 'Infografis EJS', icon: Sparkles },
  { id: 'templates', label: 'Template Narasi', icon: LayoutTemplate },
  { id: 'webhook_sosmed', label: 'Webhook & Sosmed', icon: Webhook },
  { id: 'assets', label: 'Form Assets', icon: ImageIcon },
];

const DEFAULT_PDF_DUMMY = {
  aerodrome: {
    warningType: 'AD_WRNG',
    actionType: 'ISSUE',
    seqNo: 1,
    tanggalIndo: '17/09/2026',
    validitasText: '02.20 s.d 04.20 UTC',
    issuedTimeUtc: '02.20',
    narrativeHtml: 'Terjadi <strong>angin kencang</strong> dengan kecepatan 16 knot maksimum 28 knot.',
    remarkHtml: '2 jam ke depan tidak mengalami perubahan.',
    icaoMessage: 'WATT AD WRNG 1 VALID 170220/170420 SFC WSPD 16KT MAX 28KT OBS AT 170220Z NC=',
    forecaster: 'Listy Aziza Kurnianingrum',
    nip: '19950101 201902 2 001',
    verifikator: 'Ni Putu Nonik Prianti, SST.,M.Si',
    verifikatorNip: '19880512 201012 2 001',
  },
  harian: {
    tgl1: '06 Desember 2026',
    tgl2: '07 Desember 2026',
    tgl3: '08 Desember 2026',
    forecaster: 'Forecaster On Duty',
    nip: '19940815 201902 1 003',
    narasi: 'Wilayah NTT berpotensi hujan sedang hingga lebat disertai petir.',
  },
  mingguan: {
    periodeLabel: '06 - 12 Desember 2026',
    forecaster: 'Forecaster On Duty',
    nip: '19940815 201902 1 003',
  },
  flight: {
    tglId: '2026-12-06',
    jamUtc: '00',
    validDeparture: '00.00 UTC TO 03.00 UTC',
    validArrival: '01.00 UTC TO 04.00 UTC',
    flightNumber: 'JT 691, ID 6549, GA 449',
    routeFrom: 'KOE TO SUB/CGK/DPS/WGP',
    tafBarat: 'WIII 060000Z 0600/0706 24010KT 9999 FEW020=',
    tafTimur: 'WATT 060000Z 0600/0706 11012KT 9999 FEW020=',
    metarBarat: 'WIII 060000Z 25008KT 9999 FEW020 29/23 Q1010=',
    metarTimur: 'WATT 060000Z 12010KT 9999 FEW018 30/24 Q1010=',
    sigmet: 'NIL',
    forecaster: 'Forecaster On Duty',
    shiftLeader: 'Ni Putu Nonik Prianti, SST.,M.Si',
    ASSETS: [],
  },
};

export default function AdminDashboardProducts() {
  const [visibleIds, setVisibleIds] = useState(DEFAULT_IDS);
  const [productSettings, setProductSettings] = useState({});
  const [forecasters, setForecasters] = useState([]);
  const [katimDefault, setKatimDefault] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Per-product config panel state (null = list view, string = focused config view for that product)
  const [configuringProduct, setConfiguringProduct] = useState(null);
  const selectedProduct = configuringProduct || 'aerodrome';
  const [activeTab, setActiveTab] = useState('general');

  // PDF EJS + Live Preview + Dummy JSON state
  const [ejsContent, setEjsContent] = useState('');
  const [ejsLoading, setEjsLoading] = useState(false);
  const [ejsSaving, setEjsSaving] = useState(false);
  const [dummyJsonText, setDummyJsonText] = useState(() =>
    JSON.stringify(DEFAULT_PDF_DUMMY.aerodrome, null, 2)
  );
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewError, setPreviewError] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);

  // Per-product Webhook & Form Asset inputs
  const [newWebhook, setNewWebhook] = useState({ name: '', url: '' });
  const [newAsset, setNewAsset] = useState({ key: '', label: '', url: '', type: 'image' });

  // Flight Document specific defaults, webhooks & 13 asset configs
  const [flightDefaults, setFlightDefaults] = useState({
    default_flight_number: '',
    default_route_from: '',
    n8n_taf_metar_webhook_url: '',
    n8n_sigmet_webhook_url: '',
    n8n_asset_webhook_url: '',
    icao_barat: '',
    icao_timur: '',
    asset_configs: [],
  });
  const [savingFlightDefaults, setSavingFlightDefaults] = useState(false);

  const { showToast } = useToast();

  const loadFlightDefaults = useCallback(async () => {
    try {
      const fdRes = await api.getFlightDocDefaults().catch(() => null);
      if (fdRes?.settings) {
        setFlightDefaults({
          default_flight_number: fdRes.settings.default_flight_number || '',
          default_route_from: fdRes.settings.default_route_from || '',
          n8n_taf_metar_webhook_url: fdRes.settings.n8n_taf_metar_webhook_url || '',
          n8n_sigmet_webhook_url: fdRes.settings.n8n_sigmet_webhook_url || '',
          n8n_asset_webhook_url: fdRes.settings.n8n_asset_webhook_url || '',
          icao_barat: fdRes.settings.icao_barat || '',
          icao_timur: fdRes.settings.icao_timur || '',
          asset_configs: Array.isArray(fdRes.settings.asset_configs) ? fdRes.settings.asset_configs : [],
        });
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const loadAll = async () => {
      try {
        const [cfgRes, fcRes, katimRes] = await Promise.all([
          api.getDashboardProducts(),
          api.getForecasters().catch(() => []),
          api.getKatimForecaster().catch(() => ({ data: null })),
          loadFlightDefaults(),
        ]);
        if (cfgRes?.data?.visibleIds) setVisibleIds(cfgRes.data.visibleIds);
        if (cfgRes?.data?.productSettings) setProductSettings(cfgRes.data.productSettings);
        if (Array.isArray(fcRes)) setForecasters(fcRes);
        if (katimRes?.data) setKatimDefault(katimRes.data);
      } catch {
        showToast('Gagal memuat konfigurasi produk dashboard', 'error');
      } finally {
        setIsLoading(false);
      }
    };
    loadAll();
  }, [showToast, loadFlightDefaults]);

  const handleSaveFlightDefaults = async () => {
    setSavingFlightDefaults(true);
    try {
      await api.updateFlightDocDefaults(flightDefaults);
      showToast('Pengaturan Flight Document berhasil disimpan!', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan pengaturan Flight Document', 'error');
    } finally {
      setSavingFlightDefaults(false);
    }
  };

  const activeFormMeta = CONFIGURABLE_FORMS.find((f) => f.id === selectedProduct) || CONFIGURABLE_FORMS[0];
  const currentSetting = productSettings[selectedProduct] || {
    pdfTemplate: activeFormMeta.ejsFile,
    verifikatorMode: 'katim',
    verifikatorUsername: '',
    webhookUrl: '',
    webhooks: [],
    sosmedEnabled: false,
    formAssets: [],
  };

  // Reset dummy JSON when switching selected product
  useEffect(() => {
    const sample = DEFAULT_PDF_DUMMY[selectedProduct] || {};
    setDummyJsonText(JSON.stringify(sample, null, 2));
    setPreviewHtml('');
    setPreviewError('');
  }, [selectedProduct]);

  const renderEjsPreview = useCallback(async (codeToRender, dummyText) => {
    if (!codeToRender?.trim()) return;
    let parsedDummy = {};
    try {
      parsedDummy = dummyText?.trim() ? JSON.parse(dummyText) : {};
    } catch (err) {
      setPreviewError(`JSON Dummy tidak valid: ${err.message}`);
      return;
    }

    setPreviewLoading(true);
    setPreviewError('');
    try {
      const res = await api.previewProductEjsTemplate(codeToRender, parsedDummy);
      setPreviewHtml(res.html || '');
    } catch (err) {
      setPreviewError(err.message || 'Gagal merender preview EJS');
    } finally {
      setPreviewLoading(false);
    }
  }, []);

  // Load EJS template when pdf_ejs tab is active in focused config view
  useEffect(() => {
    if (!configuringProduct || activeTab !== 'pdf_ejs') return;
    const filename = currentSetting.pdfTemplate || activeFormMeta.ejsFile;
    if (!filename) {
      setEjsContent('');
      setPreviewHtml('');
      return;
    }
    setEjsLoading(true);
    api.getProductEjsTemplate(filename)
      .then((res) => {
        const content = res.content || '';
        setEjsContent(content);
        const sample = DEFAULT_PDF_DUMMY[selectedProduct] || {};
        renderEjsPreview(content, JSON.stringify(sample, null, 2));
      })
      .catch((err) => {
        setEjsContent('');
        showToast(err.message || `Gagal memuat ${filename}`, 'error');
      })
      .finally(() => setEjsLoading(false));
  }, [configuringProduct, activeTab, selectedProduct, currentSetting.pdfTemplate, activeFormMeta.ejsFile, showToast, renderEjsPreview]);

  const toggleProduct = (id) => {
    setVisibleIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const updateProductSetting = (field, value) => {
    setProductSettings((prev) => ({
      ...prev,
      [selectedProduct]: {
        ...currentSetting,
        [field]: value,
      },
    }));
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await api.saveDashboardProducts({ visibleIds, productSettings });
      showToast('Konfigurasi produk berhasil disimpan!', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan konfigurasi', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveEjs = async () => {
    const filename = currentSetting.pdfTemplate || activeFormMeta.ejsFile;
    if (!filename) return;
    setEjsSaving(true);
    try {
      await api.saveProductEjsTemplate(filename, ejsContent);
      showToast(`Template ${filename} berhasil disimpan!`, 'success');
      renderEjsPreview(ejsContent, dummyJsonText);
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan template EJS', 'error');
    } finally {
      setEjsSaving(false);
    }
  };

  const handleAddWebhook = () => {
    if (!newWebhook.name.trim() || !newWebhook.url.trim()) {
      showToast('Nama dan URL webhook wajib diisi', 'error');
      return;
    }
    const list = Array.isArray(currentSetting.webhooks) ? currentSetting.webhooks : [];
    updateProductSetting('webhooks', [
      ...list,
      { id: Date.now(), name: newWebhook.name.trim(), url: newWebhook.url.trim(), active: true },
    ]);
    setNewWebhook({ name: '', url: '' });
  };

  const handleRemoveWebhook = (id) => {
    const list = Array.isArray(currentSetting.webhooks) ? currentSetting.webhooks : [];
    updateProductSetting('webhooks', list.filter((w) => w.id !== id));
  };

  const handleAddFormAsset = () => {
    if (!newAsset.label.trim() || !newAsset.url.trim()) {
      showToast('Label dan URL asset wajib diisi', 'error');
      return;
    }
    const list = Array.isArray(currentSetting.formAssets) ? currentSetting.formAssets : [];
    const key = newAsset.key.trim() || newAsset.label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
    updateProductSetting('formAssets', [
      ...list,
      { key, label: newAsset.label.trim(), url: newAsset.url.trim(), type: newAsset.type },
    ]);
    setNewAsset({ key: '', label: '', url: '', type: 'image' });
  };

  const handleRemoveFormAsset = (idx) => {
    const list = Array.isArray(currentSetting.formAssets) ? currentSetting.formAssets : [];
    updateProductSetting('formAssets', list.filter((_, i) => i !== idx));
  };

  const renderGroup = (title, badgeColor, items) => (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
      <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
        <h3 className="text-xs font-black uppercase tracking-widest text-[#182168] flex items-center gap-2">
          <span className={`w-2.5 h-2.5 rounded-full ${badgeColor}`} />
          {title}
        </h3>
        <span className="text-[10px] font-bold text-slate-400">
          {items.filter((i) => visibleIds.includes(i.id)).length} / {items.length} Aktif
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {items.map((item) => {
          const Icon = item.icon;
          const active = visibleIds.includes(item.id);
          const isConfigurable = CONFIGURABLE_FORMS.some((f) => f.id === item.id);
          return (
            <div
              key={item.id}
              className={`flex flex-col justify-between gap-2.5 p-3.5 rounded-xl border transition-all ${
                active
                  ? 'bg-[#1A499A]/5 border-[#1A499A]/40 shadow-xs'
                  : 'bg-slate-50/70 border-slate-200 opacity-85 hover:opacity-100'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      active ? 'bg-[#1A499A] text-white' : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    <Icon size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-black text-[#182168] truncate">{item.label}</p>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate">
                      {item.implemented ? 'Aktif' : 'Under Construction'}
                    </p>
                  </div>
                </div>

                {/* Toggle Switch ONLY */}
                <button
                  type="button"
                  onClick={() => toggleProduct(item.id)}
                  title={active ? 'Nonaktifkan dari Dashboard' : 'Tampilkan di Dashboard'}
                  className={`w-10 h-5 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                    active ? 'bg-[#60A945]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                      active ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {isConfigurable && (
                <button
                  type="button"
                  onClick={() => {
                    setConfiguringProduct(item.id);
                    setActiveTab('general');
                  }}
                  className="w-full py-1.5 px-3 rounded-lg bg-white hover:bg-[#182168] text-[#182168] hover:text-white border border-slate-200 text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
                >
                  <Settings size={13} /> Konfigurasi Form
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-400 text-xs font-bold">
        Memuat konfigurasi produk...
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in-up">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#182168] text-white flex items-center justify-center">
            <LayoutGrid size={20} />
          </div>
          <div>
            <h2 className="text-base font-black text-[#182168]">Produk Dashboard & Konfigurasi Form</h2>
            <p className="text-xs text-slate-500">
              Pilih salah satu produk di bawah untuk mengatur konfigurasi khusus form tersebut saja (terisolasi per produk).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setVisibleIds(DEFAULT_IDS)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 flex items-center gap-1.5"
          >
            <RotateCcw size={14} /> Reset Tampilan
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className="px-4 py-2 rounded-xl bg-[#1A499A] hover:bg-[#182168] text-white text-xs font-black flex items-center gap-1.5 shadow-sm disabled:opacity-50"
          >
            <Save size={14} /> {isSaving ? 'Menyimpan...' : 'Simpan Semua Perubahan'}
          </button>
        </div>
      </div>

      {/* Section 1: Dashboard Visibility List OR Section 2: Focused Form Configuration */}
      {!configuringProduct ? (
        <>
          {renderGroup('Produk Utama (Dashboard)', 'bg-[#60A945]', MAIN_PRODUCTS)}
          {renderGroup('Produk & Modul Lainnya', 'bg-[#FAC016]', OTHER_PRODUCTS)}
          {renderGroup('Database TAF & METAR', 'bg-[#4D99D3]', DATABASE_NAV)}
        </>
      ) : (
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setConfiguringProduct(null)}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <ArrowLeft size={14} /> Kembali
            </button>
            <div>
              <h3 className="text-sm font-black text-[#182168] uppercase tracking-wider">
                Konfigurasi Form: <span className="text-[#F36821]">{activeFormMeta.label}</span>
              </h3>
              <p className="text-xs text-slate-500">
                Semua pengaturan di bawah ini berlaku khusus untuk <strong>{activeFormMeta.label}</strong>.
              </p>
            </div>
          </div>
        </div>

        {/* Sub-tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-slate-100 pb-3">
          {CONFIG_TABS.map((tab) => {
            const TabIcon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                  active
                    ? 'bg-[#1A499A] text-white shadow-xs'
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <TabIcon size={14} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Verifikator & Umum */}
        {activeTab === 'general' && (
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 max-w-2xl">
            <div className="text-xs font-black text-[#182168] uppercase tracking-wider flex items-center gap-1.5">
              <UserCheck size={15} className="text-[#60A945]" /> Verifikator Default ({activeFormMeta.label})
            </div>
            <p className="text-[11px] text-slate-500">
              Secara default menggunakan <strong>Katim Forecaster</strong> ({katimDefault?.name || 'Ni Putu Nonik Prianti, SST.,M.Si'}). Anda dapat memilih verifikator khusus untuk form ini.
            </p>

            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  checked={currentSetting.verifikatorMode !== 'custom'}
                  onChange={() => updateProductSetting('verifikatorMode', 'katim')}
                />
                Gunakan Katim Forecaster Otomatis ({katimDefault?.name || 'Ni Putu Nonik'})
              </label>

              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  checked={currentSetting.verifikatorMode === 'custom'}
                  onChange={() => updateProductSetting('verifikatorMode', 'custom')}
                />
                Pilih Verifikator Khusus untuk {activeFormMeta.label}
              </label>
            </div>

            {currentSetting.verifikatorMode === 'custom' && (
              <select
                value={currentSetting.verifikatorUsername || ''}
                onChange={(e) => updateProductSetting('verifikatorUsername', e.target.value)}
                className="w-full px-3 py-2 text-xs font-bold bg-white border border-slate-200 rounded-xl"
              >
                <option value="">-- Pilih Petugas Verifikator --</option>
                {forecasters.map((fc) => (
                  <option key={fc.username || fc.name} value={fc.username || fc.name}>
                    {fc.name}
                  </option>
                ))}
              </select>
            )}

            {['harian', 'mingguan', 'bandara'].includes(selectedProduct) && (
              <div className="mt-4 pt-4 border-t border-slate-200 space-y-2">
                <label htmlFor="recentInputCount" className="block font-display text-xs font-semibold text-slate-600">
                  Input terakhir di Cari Template
                </label>
                <select
                  id="recentInputCount"
                  value={String(currentSetting.recentInputCount ?? 3)}
                  onChange={(e) => updateProductSetting('recentInputCount', Number(e.target.value))}
                  className="w-full sm:w-64 px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl"
                >
                  <option value="0">Nonaktif</option>
                  <option value="1">1 input terakhir</option>
                  <option value="2">2 input terakhir</option>
                  <option value="3">3 input terakhir (default)</option>
                </select>
                <p className="text-xs text-slate-500">
                  Poin narasi dari input tersimpan sebelumnya tampil di atas daftar template saat menekan Cari Template di form {activeFormMeta.label}. Poin yang sama hanya tampil sekali.
                </p>
              </div>
            )}

            {selectedProduct === 'aerodrome' && (
              <div className="mt-4 pt-4 border-t border-slate-200 space-y-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Heading Sandi WMO/ICAO (Prefix)
                  </label>
                  <input
                    type="text"
                    value={currentSetting.wmoHeading ?? 'WOID42'}
                    onChange={(e) => updateProductSetting('wmoHeading', e.target.value.toUpperCase())}
                    placeholder="WOID42"
                    className="w-full px-3 py-2 text-xs font-mono font-bold uppercase bg-white border border-slate-200 rounded-xl"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Format otomatis di atas sandi: <span className="font-mono font-bold">{(currentSetting.wmoHeading ?? 'WOID42') || 'WOID42'} WATT DDHHMM</span>
                  </p>
                </div>

                <div className="text-xs font-black text-[#182168] uppercase tracking-wider pt-2">
                  Jam Operasional Bandara (Pasal 17A PerBMKG 1/2021)
                </div>
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!currentSetting.opsConfig?.is24H}
                    onChange={(e) =>
                      updateProductSetting('opsConfig', {
                        is24H: e.target.checked,
                        startUtc: currentSetting.opsConfig?.startUtc || '22:00',
                        endUtc: currentSetting.opsConfig?.endUtc || '14:00',
                      })
                    }
                    className="accent-[#1A499A]"
                  />
                  Operasional 24 Jam (H24)
                </label>

                {!currentSetting.opsConfig?.is24H && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                        Jam Buka (UTC)
                      </label>
                      <input
                        type="time"
                        value={currentSetting.opsConfig?.startUtc || '22:00'}
                        onChange={(e) =>
                          updateProductSetting('opsConfig', {
                            ...(currentSetting.opsConfig || { is24H: false, endUtc: '14:00' }),
                            startUtc: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-200 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                        Jam Tutup (UTC)
                      </label>
                      <input
                        type="time"
                        value={currentSetting.opsConfig?.endUtc || '14:00'}
                        onChange={(e) =>
                          updateProductSetting('opsConfig', {
                            ...(currentSetting.opsConfig || { is24H: false, startUtc: '22:00' }),
                            endUtc: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-200 rounded-xl"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {selectedProduct === 'lewotobi' && (
              <LewotobiSettingsPanel
                currentSetting={currentSetting}
                updateProductSetting={updateProductSetting}
              />
            )}

            {selectedProduct === 'nowcasting' && (
              <NowcastingSettingsPanel
                currentSetting={currentSetting}
                updateProductSetting={updateProductSetting}
              />
            )}

            <div className="pt-2">
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="px-4 py-2 rounded-xl bg-[#1A499A] hover:bg-[#182168] text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Save size={13} /> Simpan Pengaturan {activeFormMeta.label}
              </button>
            </div>
          </div>
        )}

        {/* Tab 2: Dokumen PDF (EJS) with Live Preview & Dummy JSON */}
        {activeTab === 'pdf_ejs' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-600">
                File Template EJS: <span className="font-mono text-[#182168]">{currentSetting.pdfTemplate || activeFormMeta.ejsFile || 'Belum tersedia'}</span>
              </div>
              {(currentSetting.pdfTemplate || activeFormMeta.ejsFile) && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => renderEjsPreview(ejsContent, dummyJsonText)}
                    disabled={previewLoading}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Play size={13} /> {previewLoading ? 'Merender...' : 'Render Preview'}
                  </button>
                  <button
                    type="button"
                    disabled={ejsSaving || ejsLoading}
                    onClick={handleSaveEjs}
                    className="px-4 py-2 rounded-xl bg-[#60A945] hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Save size={14} /> {ejsSaving ? 'Menyimpan...' : 'Simpan Template EJS'}
                  </button>
                </div>
              )}
            </div>

            {!(currentSetting.pdfTemplate || activeFormMeta.ejsFile) ? (
              <div className="p-8 text-center text-xs text-slate-400 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                Form ini belum menggunakan template EJS PDF khusus.
              </div>
            ) : ejsLoading ? (
              <div className="p-8 text-center text-xs text-slate-400">Memuat kode EJS...</div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Left: EJS Code + Dummy Data Input */}
                <div className="lg:col-span-6 space-y-3">
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1 flex items-center gap-1">
                      <Code2 size={12} /> Kode Template EJS
                    </div>
                    <textarea
                      rows={16}
                      value={ejsContent}
                      onChange={(e) => setEjsContent(e.target.value)}
                      spellCheck={false}
                      className="w-full font-mono text-xs bg-slate-950 text-emerald-300 p-3.5 rounded-2xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-[#1A499A]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                        Input Dummy Data (JSON) untuk Preview
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const resetText = JSON.stringify(DEFAULT_PDF_DUMMY[selectedProduct] || {}, null, 2);
                          setDummyJsonText(resetText);
                          renderEjsPreview(ejsContent, resetText);
                        }}
                        className="text-[10px] font-bold text-[#1A499A] hover:underline"
                      >
                        Reset Dummy
                      </button>
                    </div>
                    <textarea
                      rows={8}
                      value={dummyJsonText}
                      onChange={(e) => setDummyJsonText(e.target.value)}
                      spellCheck={false}
                      className="w-full font-mono text-[11px] bg-slate-900 text-amber-200 p-3 rounded-2xl border border-slate-800 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Right: Live Preview */}
                <div className="lg:col-span-6 flex flex-col">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1 flex items-center gap-1">
                    <Eye size={12} /> Live Preview Dokumen PDF
                  </div>
                  {previewError && (
                    <div className="p-2.5 mb-2 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-mono">
                      {previewError}
                    </div>
                  )}
                  <div className="flex-1 bg-slate-100 rounded-2xl border border-slate-200 overflow-hidden min-h-[540px]">
                    {previewHtml ? (
                      <iframe
                        title="PDF EJS Live Preview"
                        srcDoc={previewHtml}
                        className="w-full h-full min-h-[540px] bg-white"
                      />
                    ) : (
                      <div className="flex items-center justify-center h-full text-xs text-slate-400">
                        Klik &quot;Render Preview&quot; untuk melihat hasil dokumen PDF.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Infografis EJS (Strictly locked to selectedProduct) */}
        {activeTab === 'infographics' && (
          <div className="space-y-4">
            {PHENOMENON_FORMS.includes(selectedProduct) && (
              <PhenomenonRulesPanel
                formId={selectedProduct}
                formLabel={activeFormMeta.label}
                currentSetting={currentSetting}
                updateProductSetting={updateProductSetting}
                onSave={handleSave}
                isSaving={isSaving}
              />
            )}
            <AdminInfographics lockedFormId={selectedProduct} />
          </div>
        )}

        {/* Tab 4: Template Narasi (Strictly locked to selectedProduct) */}
        {activeTab === 'templates' && <AdminTemplates lockedProduct={selectedProduct} />}

        {/* Tab 5: Webhook & Sosmed (Strictly for selectedProduct) */}
        {activeTab === 'webhook_sosmed' && (
          <div className="space-y-5 p-2">
            {selectedProduct === 'flight' && (
              <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black text-[#182168] uppercase tracking-wider">
                    Default & Webhook n8n — Flight Document
                  </h4>
                  <button
                    type="button"
                    onClick={handleSaveFlightDefaults}
                    disabled={savingFlightDefaults}
                    className="px-4 py-1.5 rounded-xl bg-[#60A945] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Save size={13} />
                    {savingFlightDefaults ? 'Menyimpan...' : 'Simpan Pengaturan Flight Doc'}
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="md:col-span-2">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Default Flight Number</label>
                    <textarea
                      rows={2}
                      value={flightDefaults.default_flight_number}
                      onChange={(e) => setFlightDefaults({ ...flightDefaults, default_flight_number: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl font-mono"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Default Route From</label>
                    <input
                      type="text"
                      value={flightDefaults.default_route_from}
                      onChange={(e) => setFlightDefaults({ ...flightDefaults, default_route_from: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Webhook n8n TAF & METAR</label>
                    <input
                      type="url"
                      value={flightDefaults.n8n_taf_metar_webhook_url}
                      onChange={(e) => setFlightDefaults({ ...flightDefaults, n8n_taf_metar_webhook_url: e.target.value })}
                      placeholder="https://n8n.../webhook/taf-metar"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Webhook n8n SIGMET</label>
                    <input
                      type="url"
                      value={flightDefaults.n8n_sigmet_webhook_url}
                      onChange={(e) => setFlightDefaults({ ...flightDefaults, n8n_sigmet_webhook_url: e.target.value })}
                      placeholder="https://n8n.../webhook/sigmet"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl font-mono"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                      Webhook n8n Fallback Asset Error (opsional — dipanggil jika ada asset gagal/403)
                    </label>
                    <input
                      type="url"
                      value={flightDefaults.n8n_asset_webhook_url}
                      onChange={(e) => setFlightDefaults({ ...flightDefaults, n8n_asset_webhook_url: e.target.value })}
                      placeholder="https://n8n.../webhook/flight-assets"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Daftar ICAO Barat (pisahkan koma)</label>
                    <input
                      type="text"
                      value={flightDefaults.icao_barat}
                      onChange={(e) => setFlightDefaults({ ...flightDefaults, icao_barat: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Daftar ICAO Timur (pisahkan koma)</label>
                    <input
                      type="text"
                      value={flightDefaults.icao_timur}
                      onChange={(e) => setFlightDefaults({ ...flightDefaults, icao_timur: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl font-mono"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black text-[#182168] uppercase tracking-wider">
                  Sosmed & WhatsApp Control — {activeFormMeta.label}
                </h4>
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!currentSetting.sosmedEnabled}
                    onChange={(e) => updateProductSetting('sosmedEnabled', e.target.checked)}
                    className="accent-[#60A945]"
                  />
                  Aktifkan Auto-Kirim Sosmed / WA
                </label>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Webhook Utama ({activeFormMeta.label})
                </label>
                <input
                  type="url"
                  value={currentSetting.webhookUrl || ''}
                  onChange={(e) => updateProductSetting('webhookUrl', e.target.value)}
                  placeholder="https://n8n.bmkg.../webhook/..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                />
              </div>
            </div>

            {['harian', 'mingguan', 'bandara'].includes(selectedProduct) && (
              <SosmedCaptionSettings
                key={selectedProduct}
                productId={selectedProduct}
                productLabel={activeFormMeta.label}
                setting={currentSetting}
                onChange={updateProductSetting}
              />
            )}

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <h4 className="text-xs font-black text-[#182168] uppercase tracking-wider">
                Daftar Webhook Tambahan ({activeFormMeta.label})
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  placeholder="Nama Webhook (mis. WA Grup AirNav)"
                  value={newWebhook.name}
                  onChange={(e) => setNewWebhook((p) => ({ ...p, name: e.target.value }))}
                  className="sm:col-span-4 px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                />
                <input
                  type="url"
                  placeholder="https://..."
                  value={newWebhook.url}
                  onChange={(e) => setNewWebhook((p) => ({ ...p, url: e.target.value }))}
                  className="sm:col-span-6 px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                />
                <button
                  type="button"
                  onClick={handleAddWebhook}
                  className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#1A499A] text-white text-xs font-bold flex items-center justify-center gap-1"
                >
                  <Plus size={14} /> Tambah
                </button>
              </div>

              <div className="space-y-2">
                {(currentSetting.webhooks || []).length === 0 ? (
                  <p className="text-xs text-slate-400 italic">Belum ada webhook tambahan untuk form ini.</p>
                ) : (
                  (currentSetting.webhooks || []).map((wh) => (
                    <div key={wh.id} className="flex items-center justify-between bg-white px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs">
                      <div>
                        <span className="font-bold text-[#182168]">{wh.name}</span>
                        <span className="ml-2 font-mono text-[11px] text-slate-500">{wh.url}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveWebhook(wh.id)}
                        className="text-red-500 hover:text-red-700 p-1"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving}
                  className="px-4 py-2 rounded-xl bg-[#60A945] text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Save size={13} /> Simpan Webhook & Sosmed
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tab 6: Form Assets (Separate from Dashboard Atmosfer Assets) */}
        {activeTab === 'assets' && selectedProduct === 'flight' && (
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-black text-[#182168] uppercase tracking-wider">
                  Konfigurasi URL & Otomatisasi Asset Citra/Chart — Flight Document ({flightDefaults.asset_configs.length} Asset)
                </h4>
                <p className="text-[11px] text-slate-500">
                  Atur URL statis/template, aturan SIGWX BMKG (03→06, 21→00+1h), atau BOM Increment (+1 pada jam UTC tertentu).
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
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
                  className="px-3 py-1.5 rounded-xl bg-[#1A499A] text-white text-xs font-bold flex items-center gap-1"
                >
                  <Plus size={13} /> Tambah Asset
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await api.updateFlightDocDefaults({ ...flightDefaults, asset_configs: [] });
                    await loadFlightDefaults();
                    showToast('Konfigurasi asset direset ke 13 default', 'info');
                  }}
                  className="px-3 py-1.5 rounded-xl border border-amber-300 text-amber-700 bg-amber-50 text-xs font-bold hover:bg-amber-100"
                >
                  Reset 13 Default
                </button>
              </div>
            </div>

            <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
              {flightDefaults.asset_configs.map((cfg, idx) => {
                const updateCfg = (patch) => {
                  const next = flightDefaults.asset_configs.map((item, i) =>
                    i === idx ? { ...item, ...patch } : item
                  );
                  setFlightDefaults({ ...flightDefaults, asset_configs: next });
                };
                return (
                  <div key={cfg.key || idx} className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cfg.enabled !== false}
                          onChange={(e) => updateCfg({ enabled: e.target.checked })}
                          className="accent-[#60A945]"
                        />
                        Aktif
                      </label>
                      <input
                        type="text"
                        value={cfg.label || ''}
                        onChange={(e) => updateCfg({ label: e.target.value })}
                        placeholder="Label Asset"
                        className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800"
                      />
                      <select
                        value={cfg.mode || 'static'}
                        onChange={(e) => updateCfg({ mode: e.target.value })}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700"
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
                        className="text-red-500 hover:text-red-700 p-1"
                        title="Hapus Asset"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    {cfg.mode === 'bom_increment' ? (
                      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                        <input
                          type="text"
                          value={cfg.baseUrl || ''}
                          onChange={(e) => updateCfg({ baseUrl: e.target.value })}
                          placeholder="Base URL"
                          className="col-span-2 sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-mono"
                        />
                        <input
                          type="text"
                          value={cfg.prefix || ''}
                          onChange={(e) => updateCfg({ prefix: e.target.value })}
                          placeholder="Prefix (IDX/IDY)"
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-mono"
                        />
                        <input
                          type="text"
                          value={cfg.digits || ''}
                          onChange={(e) => updateCfg({ digits: e.target.value })}
                          placeholder="Digits (0166)"
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-mono"
                        />
                        <input
                          type="text"
                          value={cfg.ext || '.png'}
                          onChange={(e) => updateCfg({ ext: e.target.value })}
                          placeholder="Ext (.png)"
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-mono"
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
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-mono"
                        />
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={cfg.urlTemplate || cfg.url || ''}
                        onChange={(e) => updateCfg({ urlTemplate: e.target.value })}
                        placeholder="https://..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-mono"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={handleSaveFlightDefaults}
                disabled={savingFlightDefaults}
                className="px-4 py-2 rounded-xl bg-[#60A945] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Save size={13} />
                {savingFlightDefaults ? 'Menyimpan...' : 'Simpan Konfigurasi Asset Flight Doc'}
              </button>
            </div>
          </div>
        )}

        {/* Tab 6: Form Assets (Separate from Dashboard Atmosfer Assets) */}
        {activeTab === 'assets' && selectedProduct !== 'flight' && (
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
            <div>
              <h4 className="text-xs font-black text-[#182168] uppercase tracking-wider">
                Assets Kebutuhan Form — {activeFormMeta.label}
              </h4>
              <p className="text-[11px] text-slate-500">
                Asset di sini khusus digunakan untuk kebutuhan form/dokumen <strong>{activeFormMeta.label}</strong> (terpisah dari Atmosfer Assets pada carousel Dashboard).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                placeholder="Key (opsional)"
                value={newAsset.key}
                onChange={(e) => setNewAsset((p) => ({ ...p, key: e.target.value }))}
                className="sm:col-span-2 px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl font-mono"
              />
              <input
                type="text"
                placeholder="Label Asset (mis. Kop Surat / Chart)"
                value={newAsset.label}
                onChange={(e) => setNewAsset((p) => ({ ...p, label: e.target.value }))}
                className="sm:col-span-4 px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
              />
              <input
                type="text"
                placeholder="URL / Path Asset"
                value={newAsset.url}
                onChange={(e) => setNewAsset((p) => ({ ...p, url: e.target.value }))}
                className="sm:col-span-4 px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
              />
              <button
                type="button"
                onClick={handleAddFormAsset}
                className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#1A499A] text-white text-xs font-bold flex items-center justify-center gap-1"
              >
                <Plus size={14} /> Tambah
              </button>
            </div>

            <div className="space-y-2">
              {(currentSetting.formAssets || []).length === 0 ? (
                <p className="text-xs text-slate-400 italic">Belum ada asset khusus untuk form ini.</p>
              ) : (
                (currentSetting.formAssets || []).map((asset, idx) => (
                  <div key={`${asset.key}-${idx}`} className="flex items-center justify-between bg-white px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs">
                    <div className="min-w-0">
                      <span className="px-2 py-0.5 rounded bg-slate-100 font-mono text-[10px] font-bold text-slate-600 mr-2">
                        {asset.key}
                      </span>
                      <span className="font-bold text-[#182168]">{asset.label}</span>
                      <span className="ml-2 text-[11px] text-slate-500 break-all">{asset.url}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveFormAsset(idx)}
                      className="text-red-500 hover:text-red-700 p-1 shrink-0"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="px-4 py-2 rounded-xl bg-[#60A945] text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Save size={13} /> Simpan Assets Form
              </button>
            </div>
          </div>
        )}
      </div>
      )}
    </div>
  );
}
