import React, { useState, useEffect } from 'react';
import { Activity, Clock, CloudSun, Save } from 'lucide-react';
import api from '@/api/client';
import { AdminPageActions } from '@/components/admin/ui';
import { Button, Field, FormCard, PANEL_CLASS, fieldClass } from '@/components/form';
import { useToast } from '@/context/ToastContext';

const WIDGETS = {
  clock: { label: 'Jam digital', icon: Clock },
  ticker_dinamika: { label: 'Teks berjalan', icon: Activity },
};
const DEFAULT_WIDGET = { label: 'Carousel cuaca (Harian/Bandara)', icon: CloudSun };

export default function AdminDisplay() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState({
    theme: 'glass-dark',
    background_url: '',
    layout_mode: 'split-screen',
    widgets: []
  });
  const { showToast } = useToast();

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    try {
      setLoading(true);
      const res = await api.getDisplaySettings();
      if (res.status === 'success') {
        setConfig(res.data);
      }
    } catch (err) {
      showToast('Gagal memuat konfigurasi display: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      await api.saveDisplaySettings(config);
      showToast('Konfigurasi berhasil disimpan & aktif!', 'success');
    } catch (err) {
      showToast('Gagal menyimpan: ' + err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleWidget = (widgetId) => {
    setConfig(prev => ({
      ...prev,
      widgets: prev.widgets.map(w => w.id === widgetId ? { ...w, active: !w.active } : w)
    }));
  };

  if (loading) {
    return <p className="py-10 text-center text-sm text-slate-600"><i className="fas fa-spinner fa-spin mr-2" aria-hidden="true" />Memuat konfigurasi...</p>;
  }

  const setField = (key) => (e) => setConfig({ ...config, [key]: e.target.value });

  return (
    <div>
      <AdminPageActions>
        <Button variant="success" size="sm" icon={Save} loading={saving} onClick={handleSave}>Simpan & Terapkan</Button>
      </AdminPageActions>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <FormCard title="Tampilan" bodyClassName="space-y-4">
          <Field label="Tema warna" htmlFor="dp-theme">
            <select id="dp-theme" value={config.theme} onChange={setField('theme')} className={fieldClass()}>
              <option value="glass-dark">Gelap (kaca)</option>
              <option value="glass-light">Terang (transparan)</option>
              <option value="solid-blue">Biru BMKG</option>
            </select>
          </Field>
          <Field label="Gambar latar (URL)" htmlFor="dp-bg" hint="Kosongkan untuk memakai gradasi bawaan.">
            <input id="dp-bg" value={config.background_url} onChange={setField('background_url')} placeholder="/uploads/bg/awan.mp4 atau https://..." className={fieldClass()} />
          </Field>
          <Field label="Tata letak" htmlFor="dp-layout">
            <select id="dp-layout" value={config.layout_mode} onChange={setField('layout_mode')} className={fieldClass()}>
              <option value="split-screen">Layar terbagi (carousel & info)</option>
              <option value="full-carousel">Carousel penuh</option>
              <option value="grid">Grid dashboard</option>
            </select>
          </Field>
        </FormCard>

        <FormCard title="Widget" subtitle="Bagian yang tampil di layar display." bodyClassName="space-y-3">
          {config.widgets.map((widget) => {
            const { label, icon: WidgetIcon } = WIDGETS[widget.type] || DEFAULT_WIDGET;
            return (
              <label key={widget.id} className={`${PANEL_CLASS} flex items-center gap-3 p-3 cursor-pointer`}>
                <span className={`w-9 h-9 shrink-0 rounded-xl flex items-center justify-center ${widget.active ? 'bg-[#1A499A] text-white' : 'bg-slate-200 text-slate-600'}`}>
                  <WidgetIcon size={18} aria-hidden="true" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold text-[#182168]">{label}</span>
                  <span className="block text-xs text-slate-600">Posisi: {widget.position || 'bawah'}</span>
                </span>
                <input type="checkbox" checked={Boolean(widget.active)} onChange={() => toggleWidget(widget.id)} className="w-4 h-4 accent-[#1A499A]" />
              </label>
            );
          })}
        </FormCard>
      </div>
    </div>
  );
}
