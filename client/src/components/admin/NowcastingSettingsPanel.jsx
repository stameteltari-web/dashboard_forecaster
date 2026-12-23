import React, { useState, useEffect } from 'react';
import { MapPin, Upload, CheckCircle2, Layers, Globe } from 'lucide-react';
import { LABEL_CLASS, fieldClass } from '@/components/form';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';

export default function NowcastingSettingsPanel({ currentSetting, updateProductSetting }) {
  const { showToast } = useToast();
  const [mapMeta, setMapMeta] = useState(null);
  const [hasMap, setHasMap] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [savingMeta, setSavingMeta] = useState(false);
  const [kabKey, setKabKey] = useState('WADMKK');
  const [kecKey, setKecKey] = useState('WADMKC');
  const [layoutMode, setLayoutMode] = useState('ntt_inset');

  useEffect(() => {
    api.getNowcastingMapData()
      .then((res) => {
        setHasMap(!!res.hasMap);
        if (res.meta) {
          setMapMeta(res.meta);
          setKabKey(res.meta.kabKey || 'WADMKK');
          setKecKey(res.meta.kecKey || 'WADMKC');
          setLayoutMode(res.meta.layoutMode || 'ntt_inset');
        }
      })
      .catch(() => {});
  }, []);

  const handleUploadMap = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await api.uploadNowcastingMap(file);
      setHasMap(true);
      setMapMeta(res.meta);
      setKabKey(res.meta.kabKey || '');
      setKecKey(res.meta.kecKey || '');
      setLayoutMode(res.meta.layoutMode || 'ntt_inset');
      showToast(`Peta berhasil diunggah (${res.meta.featureCount} poligon kecamatan)`, 'success');
    } catch (err) {
      showToast(err.message || 'Gagal mengunggah file peta', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveMapConfig = async () => {
    setSavingMeta(true);
    try {
      const res = await api.updateNowcastingMapConfig({ kabKey, kecKey, layoutMode });
      setMapMeta(res.meta);
      showToast('Konfigurasi atribut peta disimpan', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan konfigurasi peta', 'error');
    } finally {
      setSavingMeta(false);
    }
  };

  return (
    <div className="mt-4 pt-4 border-t border-[#E6E7E8] space-y-5">
      {/* Default Narasi & Identitas Perban 9 */}
      <div className="space-y-3">
        <div className="text-xs font-semibold text-[#182168] flex items-center gap-1.5">
          <Globe size={14} className="text-[#1A499A]" /> Pengaturan Default Nowcasting (Perban No. 9 / 2022)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={LABEL_CLASS}>
              Wilayah Default (*1)
            </label>
            <input
              type="text"
              value={currentSetting.wilayahDefault || 'Nusa Tenggara Timur'}
              onChange={(e) => updateProductSetting('wilayahDefault', e.target.value)}
              className={fieldClass({ size: 'sm' })}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>
              Unit Organisasi (*9)
            </label>
            <input
              type="text"
              value={currentSetting.unitOrganisasi || 'Prakirawan BMKG Nusa Tenggara Timur'}
              onChange={(e) => updateProductSetting('unitOrganisasi', e.target.value)}
              className={fieldClass({ size: 'sm' })}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>
              Alamat Laman Resmi BMKG
            </label>
            <input
              type="text"
              value={currentSetting.lamanResmi || 'https://nowcasting.bmkg.go.id'}
              onChange={(e) => updateProductSetting('lamanResmi', e.target.value)}
              className={fieldClass({ size: 'sm' })}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>
              Footer Website
            </label>
            <input
              type="text"
              value={currentSetting.footerWeb || 'www.bmkg.go.id'}
              onChange={(e) => updateProductSetting('footerWeb', e.target.value)}
              className={fieldClass({ size: 'sm' })}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>
              Footer Akun Sosmed
            </label>
            <input
              type="text"
              value={currentSetting.footerSosmed || 'infoBMKG'}
              onChange={(e) => updateProductSetting('footerSosmed', e.target.value)}
              className={fieldClass({ size: 'sm' })}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>
              Footer Call Center
            </label>
            <input
              type="text"
              value={currentSetting.footerCallCenter || 'call center 196'}
              onChange={(e) => updateProductSetting('footerCallCenter', e.target.value)}
              className={fieldClass({ size: 'sm' })}
            />
          </div>
        </div>
      </div>

      {/* Upload & Konfigurasi Peta SHP / GeoJSON */}
      <div className="pt-4 border-t border-[#E6E7E8] space-y-3">
        <div className="text-xs font-semibold text-[#182168] flex items-center gap-1.5">
          <MapPin size={14} className="text-[#F36821]" /> Peta Wilayah Kecamatan (SHP / GeoJSON)
        </div>
        <p className="text-xs text-slate-500">
          Unggah file batas kecamatan dalam format <strong>.zip</strong> (berisi <code>.shp</code> + <code>.dbf</code>) atau <strong>.geojson</strong>. Peta ini digunakan untuk pewarnaan otomatis poligon pada Infografis Nowcasting.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 px-4 py-2 bg-[#1A499A] hover:bg-[#182168] text-white text-xs font-bold rounded-xl cursor-pointer transition shadow-xs">
            <Upload size={14} />
            <span>{uploading ? 'Memproses Peta...' : 'Unggah SHP (.zip) / GeoJSON'}</span>
            <input
              type="file"
              accept=".zip,.shp,.geojson,.json"
              onChange={handleUploadMap}
              disabled={uploading}
              className="hidden"
            />
          </label>

          {hasMap && mapMeta && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#8DC341]/20 border border-[#60A945]/30 text-[#3f7a2c] text-xs font-bold">
              <CheckCircle2 size={14} />
              {mapMeta.fileName} ({mapMeta.featureCount} poligon)
            </span>
          )}
        </div>

        {hasMap && mapMeta && (
          <div className="p-3 bg-white rounded-xl border border-[#E6E7E8] space-y-3">
            <div className="text-xs font-semibold text-[#182168] flex items-center gap-1.5">
              <Layers size={13} /> Pemetaan Atribut & Tata Letak Peta
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={LABEL_CLASS}>
                  Kolom Kabupaten/Kota
                </label>
                <select
                  value={kabKey}
                  onChange={(e) => setKabKey(e.target.value)}
                  className={fieldClass({ size: 'sm' })}
                >
                  {(mapMeta.availableFields || []).map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS}>
                  Kolom Kecamatan
                </label>
                <select
                  value={kecKey}
                  onChange={(e) => setKecKey(e.target.value)}
                  className={fieldClass({ size: 'sm' })}
                >
                  {(mapMeta.availableFields || []).map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS}>
                  Tata Letak Peta
                </label>
                <select
                  value={layoutMode}
                  onChange={(e) => setLayoutMode(e.target.value)}
                  className={fieldClass({ size: 'sm' })}
                >
                  <option value="ntt_inset">Inset NTT (Flores, Timor, Sumba, Sabu)</option>
                  <option value="full">Peta Penuh (Auto-Fit)</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveMapConfig}
                disabled={savingMeta}
                className="px-3.5 py-1.5 bg-[#60A945] hover:bg-[#4e8f37] text-white text-xs font-bold rounded-lg transition"
              >
                {savingMeta ? 'Menyimpan...' : 'Simpan Konfigurasi Peta'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
