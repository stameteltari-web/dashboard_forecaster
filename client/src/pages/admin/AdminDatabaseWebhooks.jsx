import React, { useState, useEffect } from 'react';
import { Webhook, Save, Play, Copy, CheckCircle2, X, ShieldCheck, Clock } from 'lucide-react';
import api from '@/api/client';

export default function AdminDatabaseWebhooks() {
  const [settings, setSettings] = useState({
    n8n_metar_webhook_url: 'https://n8n.projecteltari.shop/webhook/gtsmetar',
    n8n_taf_webhook_url: '',
    n8n_secret_key: '',
    metar_auto_sync_enabled: true,
    metar_sync_minute_offset: 2,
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
        if (res?.settings) setSettings(res.settings);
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
      if (res?.settings) setSettings(res.settings);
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
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs font-semibold text-slate-400">
        Memuat konfigurasi webhook...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#182168] text-[#FAC016] flex items-center justify-center shrink-0">
            <Webhook size={20} />
          </div>
          <div>
            <h1 className="text-base font-black text-[#182168]">Webhook Database (TAF &amp; METAR)</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Panel khusus konfigurasi webhook n8n di luar Produk Utama &amp; Produk Lainnya.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTestTaf}
            disabled={testingTaf}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold hover:bg-sky-700 disabled:opacity-60"
          >
            <Play size={14} />
            {testingTaf ? 'Mengetes...' : 'Test Pull TAF n8n'}
          </button>
          <button
            type="button"
            onClick={handleTestMetar}
            disabled={testing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-60"
          >
            <Play size={14} />
            {testing ? 'Mengetes...' : 'Test Pull METAR n8n'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}><X size={14} /></button>
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center justify-between">
          <span className="flex items-center gap-2"><CheckCircle2 size={15} /> {notice}</span>
          <button type="button" onClick={() => setNotice('')}><X size={14} /></button>
        </div>
      )}

      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4 text-xs">
        <div>
          <label className="block font-bold text-slate-700 mb-1">URL Webhook n8n (GET METAR)</label>
          <input
            type="url"
            required
            value={settings.n8n_metar_webhook_url}
            onChange={(e) => setSettings({ ...settings, n8n_metar_webhook_url: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-mono text-xs"
            placeholder="https://n8n.projecteltari.shop/webhook/gtsmetar"
          />
          <p className="text-[11px] text-slate-400 mt-1">
            Dipanggil otomatis setiap 6 jam (00, 06, 12, 18 UTC) dan saat tombol &quot;Get Manual dari n8n&quot; ditekan.
          </p>
        </div>

        <div>
          <label className="block font-bold text-slate-700 mb-1">URL Webhook n8n (GET TAF Manual)</label>
          <input
            type="url"
            value={settings.n8n_taf_webhook_url || ''}
            onChange={(e) => setSettings({ ...settings, n8n_taf_webhook_url: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-mono text-xs"
            placeholder="https://n8n.projecteltari.shop/webhook/gtstaf (opsional)"
          />
          <p className="text-[11px] text-slate-400 mt-1">
            Dipanggil saat tombol &quot;Get Manual dari n8n&quot; di halaman Database TAF ditekan.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Secret Key Webhook Masuk (n8n → Portal)
            </label>
            <input
              type="text"
              value={settings.n8n_secret_key || ''}
              onChange={(e) => setSettings({ ...settings, n8n_secret_key: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-mono text-xs"
              placeholder={hasEnvSecret ? '(Kosongkan untuk pakai N8N_SECRET_KEY dari .env)' : 'Masukkan secret key'}
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1.5">
              <Clock size={13} className="text-[#1A499A]" /> Offset Menit Scheduler METAR (UTC)
            </label>
            <input
              type="number"
              min={0}
              max={55}
              value={settings.metar_sync_minute_offset}
              onChange={(e) => setSettings({ ...settings, metar_sync_minute_offset: Number(e.target.value) })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-semibold"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Contoh: 2 berarti sync jalan di 00:02, 06:02, 12:02, 18:02 UTC.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(settings.metar_auto_sync_enabled)}
              onChange={(e) => setSettings({ ...settings, metar_auto_sync_enabled: e.target.checked })}
            />
            <div>
              <div className="font-bold text-slate-800">Aktifkan Scheduler Otomatis METAR (6 Jam)</div>
              <div className="text-[11px] text-slate-500">Tarik METAR otomatis jam 00, 06, 12, 18 UTC</div>
            </div>
          </label>

          <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-not-allowed opacity-70">
            <input
              type="checkbox"
              disabled
              checked={Boolean(settings.taf_schedule_auto_assign_enabled)}
              onChange={(e) => setSettings({ ...settings, taf_schedule_auto_assign_enabled: e.target.checked })}
            />
            <div>
              <div className="font-bold text-slate-700">Auto-Assign Forecaster via Jadwal Dinas</div>
              <div className="text-[11px] text-slate-500">Saat ini dinonaktifkan sesuai kebijakan</div>
            </div>
          </label>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#182168] text-white font-bold hover:bg-[#1A499A] disabled:opacity-60"
          >
            <Save size={15} />
            {saving ? 'Menyimpan...' : 'Simpan Konfigurasi'}
          </button>
        </div>
      </form>

      {/* Endpoint Info untuk n8n */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3 text-xs">
        <h2 className="font-black text-[#182168] flex items-center gap-2 uppercase tracking-wider">
          <ShieldCheck size={16} className="text-[#4D99D3]" /> Endpoint Push dari n8n ke Portal
        </h2>
        <div className="space-y-2.5">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-bold text-slate-700">POST TAF Masuk (n8n → Portal)</div>
              <div className="font-mono text-[11px] text-slate-600 truncate">{tafWebhookUrl}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Body JSON: {`{ "tanggal": "YYYY-MM-DD", "jam": "00|06|12|18", "station_icao": "WATT", "taf": "...", "key": "..." }`}
              </div>
            </div>
            <button
              type="button"
              onClick={() => copyText('taf', tafWebhookUrl)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-[11px] shrink-0"
            >
              {copiedKey === 'taf' ? 'Tersalin!' : <span className="inline-flex items-center gap-1"><Copy size={12} /> Copy</span>}
            </button>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-bold text-slate-700">POST METAR Masuk Opsional (n8n → Portal)</div>
              <div className="font-mono text-[11px] text-slate-600 truncate">{metarPushWebhookUrl}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Body JSON: {`{ "id": "...", "tanggal": "YYYY-MM-DD", "jam": "HH:mm", "sandi": "...", "key": "..." }`}
              </div>
            </div>
            <button
              type="button"
              onClick={() => copyText('metar', metarPushWebhookUrl)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-[11px] shrink-0"
            >
              {copiedKey === 'metar' ? 'Tersalin!' : <span className="inline-flex items-center gap-1"><Copy size={12} /> Copy</span>}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
