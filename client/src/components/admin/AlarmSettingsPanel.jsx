import React, { useEffect, useState } from 'react';
import { BellRing, Save } from 'lucide-react';
import api from '@/api/client';
import { useToast } from '@/context/ToastContext';
import { Button, fieldClass } from '@/components/form';

const ROWS = [
  { id: 'harian', label: 'Peringatan Dini Harian', type: 'jam', note: 'Setiap hari' },
  { id: 'mingguan', label: 'Prospek Mingguan', type: 'jam', note: 'Selasa dan Jumat' },
  { id: 'bandara', label: 'Peringatan Bandara', type: 'jam', note: 'Setiap hari, untuk H+1 menurut tanggal UTC (berganti 08.00 WITA)' },
  { id: 'taf', label: 'TAF WATT', type: 'menit', note: 'Sebelum jam kirim 23/05/11/17 UTC' },
  { id: 'flight', label: 'Flight Document', type: 'menit', note: 'Sebelum jam dokumen 00/03/06/21 UTC' },
  { id: 'lewotobi', label: 'Info Cuaca Lewotobi', type: 'aktif', note: 'Saat masa berlaku terbitan terakhir habis' },
];

/** Admin → Produk Dashboard: jam alarm per produk. Disimpan terpisah dari "Simpan Semua Perubahan". */
export default function AlarmSettingsPanel() {
  const { showToast } = useToast();
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.getAlarmSettings().then((r) => setSettings(r.settings)).catch((err) => setError(err.message || 'Gagal memuat pengaturan alarm'));
  }, []);

  const update = (id, patch) => setSettings((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = { ...settings };
      ['taf', 'flight'].forEach((id) => { payload[id] = { ...payload[id], menit: payload[id].menit === '' ? -1 : Number(payload[id].menit) }; });
      const res = await api.saveAlarmSettings(payload);
      setSettings(res.settings);
      showToast('Pengaturan alarm berhasil disimpan!', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan pengaturan alarm', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-line bg-surface p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2.5">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-ink"><BellRing size={16} className="text-accent" /> Alarm Produk</h3>
          <p className="text-xs text-ink-soft">Berbunyi di semua browser yang sedang login sampai produk selesai atau di-mute. Kosongkan jam untuk mematikan.</p>
        </div>
        <Button variant="success" size="sm" icon={Save} loading={saving} disabled={!settings} onClick={handleSave}>Simpan Alarm</Button>
      </div>
      {error && <p className="text-sm text-[#DD101A]">{error}</p>}
      {settings && (
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {ROWS.map((row) => {
            const value = settings[row.id];
            return (
              <div key={row.id} className="flex flex-col gap-2 rounded-xl border border-line p-3">
                <div>
                  <p className="text-sm font-semibold text-ink">{row.label}</p>
                  <p className="text-xs text-ink-soft">{row.note}</p>
                </div>
                {row.type === 'jam' ? (
                  <label className="flex items-center gap-2 text-xs font-semibold text-ink-soft">
                    Jam (WITA)
                    <input type="time" value={value.jam} onChange={(e) => update(row.id, { jam: e.target.value })} className={fieldClass({ size: 'sm', className: 'max-w-36' })} />
                  </label>
                ) : (
                  <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-ink-soft">
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={value.enabled} onChange={(e) => update(row.id, { enabled: e.target.checked })} className="h-4 w-4 accent-[#1A499A]" />
                      Aktif
                    </label>
                    {row.type === 'menit' && (
                      <label className="flex items-center gap-2">
                        <input type="number" min="0" max="60" value={value.menit} disabled={!value.enabled} onChange={(e) => update(row.id, { menit: e.target.value })} className={fieldClass({ size: 'sm', className: 'max-w-20' })} />
                        menit sebelumnya
                      </label>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
