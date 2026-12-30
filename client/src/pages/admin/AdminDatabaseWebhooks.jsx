import React, { useState, useEffect } from 'react';
import { Copy, Play, X } from 'lucide-react';
import api from '@/api/client';
import { AdminPageActions } from '@/components/admin/ui';
import { Button, Field, FormCard, PANEL_CLASS, fieldClass } from '@/components/form';

export default function AdminDatabaseWebhooks() {
  const [settings, setSettings] = useState({
    n8n_metar_webhook_url: 'https://n8n.projecteltari.shop/webhook/gtsmetar',
    n8n_taf_webhook_url: '',
    n8n_secret_key: '',
    metar_auto_sync_enabled: true,
    metar_sync_minute_offset: 3,
    taf_schedule_auto_assign_enabled: false,
  });
  const [hasEnvSecret, setHasEnvSecret] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testingTaf, setTestingTaf] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const tafWebhookUrl = `${origin}/api/taf-db/webhook`;
  const metarPushWebhookUrl = `${origin}/api/metar-db/webhook`;

  useEffect(() => {
    setLoading(true);
    api
      .getDatabaseWebhooksAdmin()
      .then((res) => {
        if (res?.settings) setSettings({ ...res.settings, metar_sync_minute_offset: Math.min(10, Math.max(3, res.settings.metar_sync_minute_offset ?? 3)) });
        setHasEnvSecret(Boolean(res?.hasEnvSecret));
      })
      .catch((err) => setError(err.message || 'Gagal memuat pengaturan webhook.'))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await api.updateDatabaseWebhooksAdmin(settings);
      if (res?.settings) setSettings({ ...res.settings, metar_sync_minute_offset: Math.min(10, Math.max(3, res.settings.metar_sync_minute_offset ?? 3)) });
      setNotice('Pengaturan Webhook Database (TAF & METAR) berhasil disimpan.');
    } catch (err) {
      setError(err.message || 'Gagal menyimpan pengaturan.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestMetar = async () => {
    setTesting(true);
    setError('');
    setNotice('');
    try {
      const res = await api.testDatabaseMetarWebhook();
      setNotice(`Test METAR berhasil: ${res.message}`);
    } catch (err) {
      setError(err.message || 'Test pull METAR gagal.');
    } finally {
      setTesting(false);
    }
  };

  const handleTestTaf = async () => {
    setTestingTaf(true);
    setError('');
    setNotice('');
    try {
      const res = await api.testDatabaseTafWebhook();
      setNotice(`Test TAF berhasil: ${res.message}`);
    } catch (err) {
      setError(err.message || 'Test pull TAF gagal.');
    } finally {
      setTestingTaf(false);
    }
  };

  const copyText = (key, text) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 2000);
  };

  if (loading) {
    return <p className="py-10 text-center text-sm text-slate-600"><i className="fas fa-spinner fa-spin mr-2" aria-hidden="true" />Memuat konfigurasi...</p>;
  }

  const setValue = (key, value) => setSettings({ ...settings, [key]: value });
  const message = error ? { text: error, clear: () => setError(''), cls: 'bg-[#DD101A]/10 border-[#DD101A]/30 text-[#DD101A]' }
    : notice ? { text: notice, clear: () => setNotice(''), cls: 'bg-[#8DC341]/20 border-[#60A945]/30 text-[#3f7a2c]' }
      : null;
  const endpoints = [
    { key: 'taf', label: 'TAF masuk', url: tafWebhookUrl, body: '{ "tanggal": "YYYY-MM-DD", "jam": "00|06|12|18", "station_icao": "WATT", "taf": "...", "key": "..." }' },
    { key: 'metar', label: 'METAR masuk (opsional)', url: metarPushWebhookUrl, body: '{ "id": "...", "tanggal": "YYYY-MM-DD", "jam": "HH:mm", "sandi": "...", "key": "..." }' },
  ];

  return (
    <div className="space-y-6">
      <AdminPageActions>
        <Button variant="secondary" size="sm" icon={Play} loading={testingTaf} onClick={handleTestTaf}>Uji Ambil TAF</Button>
        <Button variant="secondary" size="sm" icon={Play} loading={testing} onClick={handleTestMetar}>Uji Ambil METAR</Button>
      </AdminPageActions>

      {message && (
        <div role="status" className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-semibold ${message.cls}`}>
          <span>{message.text}</span>
          <button type="button" onClick={message.clear} aria-label="Tutup pesan"><X size={16} /></button>
        </div>
      )}

      <form onSubmit={handleSave}>
        <FormCard
          title="Pengambilan data dari n8n"
          actions={<Button type="submit" variant="success" size="sm" icon="fas fa-save" loading={saving}>Simpan</Button>}
          bodyClassName="space-y-4"
        >
          <Field label="URL webhook METAR" htmlFor="dw-metar" required hint="Dipanggil otomatis tiap 30 menit dan lewat tombol ambil manual di Data METAR.">
            <input id="dw-metar" type="url" required value={settings.n8n_metar_webhook_url} onChange={(e) => setValue('n8n_metar_webhook_url', e.target.value)} placeholder="https://n8n.../webhook/gtsmetar" className={fieldClass({ mono: true })} />
          </Field>
          <Field label="URL webhook TAF" htmlFor="dw-taf" hint="Opsional. Dipanggil lewat tombol ambil manual di Data TAF.">
            <input id="dw-taf" type="url" value={settings.n8n_taf_webhook_url || ''} onChange={(e) => setValue('n8n_taf_webhook_url', e.target.value)} placeholder="https://n8n.../webhook/gtstaf" className={fieldClass({ mono: true })} />
          </Field>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Kunci rahasia webhook masuk" htmlFor="dw-secret" hint={hasEnvSecret ? 'Kosongkan untuk memakai N8N_SECRET_KEY dari server.' : 'Dikirim n8n saat memanggil portal.'}>
              <input id="dw-secret" autoComplete="off" value={settings.n8n_secret_key || ''} onChange={(e) => setValue('n8n_secret_key', e.target.value)} className={fieldClass({ mono: true })} />
            </Field>
            <Field label="Menit sinkron METAR" htmlFor="dw-offset" hint="Menit setelah jam METAR, 3–10. Contoh: 3 berarti menit 03 dan 33 tiap jam.">
              <input id="dw-offset" type="number" min={3} max={10} value={settings.metar_sync_minute_offset} onChange={(e) => setValue('metar_sync_minute_offset', Number(e.target.value))} className={fieldClass()} />
            </Field>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className={`${PANEL_CLASS} flex items-start gap-3 p-3 cursor-pointer`}>
              <input type="checkbox" checked={Boolean(settings.metar_auto_sync_enabled)} onChange={(e) => setValue('metar_auto_sync_enabled', e.target.checked)} className="mt-1 accent-[#1A499A]" />
              <span>
                <span className="block text-sm font-semibold text-[#182168]">Sinkron METAR otomatis</span>
                <span className="block text-[13px] text-slate-600">Tiap 30 menit. Bila METAR belum masuk atau ada galat, dicek lagi beberapa kali.</span>
              </span>
            </label>
            <label className={`${PANEL_CLASS} flex items-start gap-3 p-3 cursor-not-allowed opacity-70`}>
              <input type="checkbox" disabled checked={Boolean(settings.taf_schedule_auto_assign_enabled)} readOnly className="mt-1" />
              <span>
                <span className="block text-sm font-semibold text-[#182168]">Assign forecaster dari jadwal dinas</span>
                <span className="block text-[13px] text-slate-600">Dinonaktifkan sesuai kebijakan.</span>
              </span>
            </label>
          </div>
        </FormCard>
      </form>

      <FormCard title="Alamat untuk n8n" subtitle="Dipakai n8n untuk mengirim data ke portal (POST, JSON)." bodyClassName="space-y-3">
        {endpoints.map((ep) => (
          <div key={ep.key} className={`${PANEL_CLASS} flex flex-wrap items-center justify-between gap-3 p-3`}>
            <div className="min-w-0 flex-1 basis-64">
              <div className="text-sm font-semibold text-[#182168]">{ep.label}</div>
              <div className="font-mono text-[13px] text-[#182168] break-all">{ep.url}</div>
              <div className="font-mono text-xs text-slate-600 break-all mt-1">{ep.body}</div>
            </div>
            <Button variant="secondary" size="sm" icon={Copy} onClick={() => copyText(ep.key, ep.url)}>{copiedKey === ep.key ? 'Tersalin' : 'Salin'}</Button>
          </div>
        ))}
      </FormCard>
    </div>
  );
}
