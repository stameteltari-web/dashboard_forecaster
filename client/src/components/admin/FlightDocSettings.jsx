import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ConfirmModal } from '@/components/Modals';
import { Button, Field, PANEL_CLASS, fieldClass } from '@/components/form';

// Dipakai di Webhook Umum dan Produk Dashboard → Flight Document, agar kedua halaman menyimpan field yang sama.

const FIELDS = [
  { key: 'default_flight_number', label: 'Nomor penerbangan bawaan', textarea: true, wide: true },
  { key: 'default_route_from', label: 'Rute asal bawaan', wide: true },
  { key: 'n8n_taf_metar_webhook_url', label: 'Webhook n8n TAF & METAR', type: 'url', placeholder: 'https://n8n.../webhook/taf-metar' },
  { key: 'n8n_sigmet_webhook_url', label: 'Webhook n8n SIGMET', type: 'url', placeholder: 'https://n8n.../webhook/sigmet' },
  { key: 'n8n_asset_webhook_url', label: 'Webhook n8n cadangan aset', type: 'url', wide: true, placeholder: 'https://n8n.../webhook/flight-assets', hint: 'Opsional. Dipanggil bila ada aset yang gagal diambil langsung.' },
  { key: 'icao_barat', label: 'Daftar ICAO barat', hint: 'Pisahkan dengan koma.' },
  { key: 'icao_timur', label: 'Daftar ICAO timur', hint: 'Pisahkan dengan koma.' },
];

export function FlightDefaultsFields({ value, onChange }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {FIELDS.map((f) => {
        const props = {
          id: `fd-${f.key}`,
          value: value[f.key] || '',
          onChange: (e) => onChange({ ...value, [f.key]: e.target.value }),
          placeholder: f.placeholder,
          className: fieldClass({ size: 'sm', mono: true }),
        };
        return (
          <Field key={f.key} label={f.label} htmlFor={props.id} hint={f.hint} className={f.wide ? 'md:col-span-2' : ''}>
            {f.textarea ? <textarea rows={2} {...props} /> : <input type={f.type || 'text'} {...props} />}
          </Field>
        );
      })}
    </div>
  );
}

/** onReset: mengembalikan aset ke daftar bawaan server (langsung tersimpan). */
export function FlightAssetConfigs({ value, onChange, onReset }) {
  const [confirmReset, setConfirmReset] = useState(false);
  const configs = value.asset_configs;
  const setConfigs = (next) => onChange({ ...value, asset_configs: next });
  const small = (extra = '') => fieldClass({ size: 'sm', mono: true, className: extra });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="font-display text-sm font-semibold text-[#182168]">Aset citra & chart ({configs.length})</h4>
          <p className="text-[13px] text-slate-600">URL tetap/token, aturan SIGWX BMKG (03→06, 21→00+1h), atau BOM (+1 pada jam UTC tertentu).</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={Plus}
            onClick={() => setConfigs([...configs, { key: `custom_asset_${Date.now()}`, label: `ASSET ${configs.length + 1}`, mode: 'static', urlTemplate: '', enabled: true }])}
          >
            Tambah Aset
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setConfirmReset(true)}>Kembalikan 13 Bawaan</Button>
        </div>
      </div>

      <div className="space-y-2.5 max-h-[460px] overflow-y-auto custom-scrollbar pr-1">
        {configs.map((cfg, idx) => {
          const update = (patch) => setConfigs(configs.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
          const name = cfg.label || `aset ${idx + 1}`;
          return (
            <div key={cfg.key || idx} className={`${PANEL_CLASS} p-3 space-y-2`}>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#182168] cursor-pointer">
                  <input type="checkbox" checked={cfg.enabled !== false} onChange={(e) => update({ enabled: e.target.checked })} className="accent-[#1A499A]" />
                  Aktif
                </label>
                <input value={cfg.label || ''} onChange={(e) => update({ label: e.target.value })} placeholder="Nama aset" aria-label="Nama aset" className={fieldClass({ size: 'sm', className: 'flex-1 min-w-[10rem]' })} />
                <select value={cfg.mode || 'static'} onChange={(e) => update({ mode: e.target.value })} aria-label={`Mode ${name}`} className={fieldClass({ size: 'sm', className: 'sm:!w-72' })}>
                  <option value="static">Tetap / token ({'{YYYYMMDD}'}, {'{HH}'})</option>
                  <option value="sigwx_bmkg">SIGWX BMKG (03→06, 21→00+1h)</option>
                  <option value="bom_increment">BOM (+1 jam tertentu)</option>
                </select>
                <Button variant="danger" size="sm" icon={Trash2} onClick={() => setConfigs(configs.filter((_, i) => i !== idx))} aria-label={`Hapus ${name}`} title="Hapus" />
              </div>
              {cfg.mode === 'bom_increment' ? (
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                  <input value={cfg.baseUrl || ''} onChange={(e) => update({ baseUrl: e.target.value })} placeholder="URL dasar" aria-label="URL dasar" className={small('col-span-2')} />
                  <input value={cfg.prefix || ''} onChange={(e) => update({ prefix: e.target.value })} placeholder="Awalan (IDX/IDY)" aria-label="Awalan" className={small()} />
                  <input value={cfg.digits || ''} onChange={(e) => update({ digits: e.target.value })} placeholder="Angka (0166)" aria-label="Angka" className={small()} />
                  <input value={cfg.ext || '.png'} onChange={(e) => update({ ext: e.target.value })} placeholder=".png" aria-label="Ekstensi" className={small()} />
                  <input
                    value={Array.isArray(cfg.incrementHours) ? cfg.incrementHours.join(',') : '03,06'}
                    onChange={(e) => update({ incrementHours: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })}
                    placeholder="Jam +1 (03,06)"
                    title="Jam UTC yang mendapat +1 (pisahkan koma)"
                    aria-label="Jam UTC yang mendapat +1"
                    className={small()}
                  />
                </div>
              ) : (
                <input value={cfg.urlTemplate || cfg.url || ''} onChange={(e) => update({ urlTemplate: e.target.value })} placeholder="https://..." aria-label={`URL ${name}`} className={small()} />
              )}
            </div>
          );
        })}
      </div>

      <ConfirmModal
        isOpen={confirmReset}
        title="Kembalikan Aset Bawaan"
        message="Semua pengaturan aset diganti dengan 13 aset bawaan dan langsung tersimpan. Lanjutkan?"
        confirmText="Ya, Kembalikan"
        onConfirm={() => { setConfirmReset(false); onReset(); }}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
}
