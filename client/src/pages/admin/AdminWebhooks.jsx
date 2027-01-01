import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/Modals';
import { Plus } from 'lucide-react';
import { AdminFormPanel, AdminPageActions, AdminTable, RowActions } from '@/components/admin/ui';
import { FlightAssetConfigs, FlightDefaultsFields } from '@/components/admin/FlightDocSettings';
import { Badge, Button, Field, FormCard, fieldClass } from '@/components/form';
import { flightDefaultsFrom } from '@/utils/flightDocDefaults';

const EMPTY_FORM = { id: null, name: '', url: '', status: 'active' };

export default function AdminWebhooks() {
  const [webhooks, setWebhooks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, id: null });
  const [flightDefaults, setFlightDefaults] = useState(() => flightDefaultsFrom());
  const [savingFlightDefaults, setSavingFlightDefaults] = useState(false);
  const [flightLoaded, setFlightLoaded] = useState(false);
  const [waDefault, setWaDefault] = useState(''); // alamat bawaan Kirim Met Report ke WA
  const [panelOpen, setPanelOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const { showToast } = useToast();

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [data, fdRes, defaults] = await Promise.all([
        api.getWebhooks(),
        api.getFlightDocDefaults().catch(() => null),
        api.getWebhookDefaults().catch(() => null),
      ]);
      setWebhooks(data);
      setWaDefault(defaults?.waObserver || '');
      if (fdRes?.settings) {
        setFlightDefaults(flightDefaultsFrom(fdRes.settings));
        setFlightLoaded(true);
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

  const handleResetAssets = async () => {
    try {
      await api.updateFlightDocDefaults({ ...flightDefaults, asset_configs: [] });
      await loadData();
      showToast('Aset dikembalikan ke 13 bawaan', 'info');
    } catch (err) {
      showToast(err.message || 'Gagal mengembalikan aset bawaan', 'error');
    }
  };

  const closePanel = () => {
    setPanelOpen(false);
    setIsEditing(false);
    setFormData(EMPTY_FORM);
  };

  const handleEdit = (webhook) => {
    setFormData({ id: webhook.id, name: webhook.name, url: webhook.url, status: webhook.status });
    setIsEditing(true);
    setPanelOpen(true);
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
    if (isSaving) return;
    setIsSaving(true);
    try {
      if (isEditing) {
        await api.updateWebhook(formData.id, { name: formData.name, url: formData.url, status: formData.status });
        showToast('Webhook diperbarui!', 'success');
      } else {
        await api.createWebhook({ name: formData.name, url: formData.url, status: formData.status });
        showToast('Webhook ditambahkan!', 'success');
      }
      closePanel();
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan webhook', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const setField = (key) => (e) => setFormData((prev) => ({ ...prev, [key]: e.target.value }));

  const showWaDefault = !isLoading && waDefault && !webhooks.some((w) => /observer/i.test(w.name));
  const addWaObserver = () => {
    setFormData({ ...EMPTY_FORM, name: 'WA OBSERVER', url: waDefault });
    setPanelOpen(true);
  };

  const columns = [
    { key: 'name', header: 'Nama', className: 'min-w-[12rem] font-semibold', render: (w) => w.name },
    { key: 'url', header: 'URL', render: (w) => <span className="block max-w-[28rem] truncate font-mono text-[13px]" title={w.url}>{w.url}</span> },
    { key: 'status', header: 'Status', className: 'whitespace-nowrap', render: (w) => <Badge tone={w.status === 'active' ? 'success' : 'neutral'}>{w.status === 'active' ? 'Aktif' : 'Nonaktif'}</Badge> },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      sticky: true,
      render: (w) => <RowActions name={w.name} onEdit={() => handleEdit(w)} onDelete={() => handleDelete(w.id)} />,
    },
  ];

  return (
    <div className="space-y-6">
      <AdminPageActions>
        <Button size="sm" icon={Plus} onClick={() => setPanelOpen(true)}>Tambah Webhook</Button>
      </AdminPageActions>

      <AdminTable columns={columns} rows={webhooks} loading={isLoading} emptyText="Belum ada webhook." />

      {showWaDefault && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink">
          <p className="min-w-0">
            <b className="font-display">Kirim Met Report ke WA</b> memakai alamat bawaan: <span className="break-all font-mono text-[13px]">{waDefault}</span>
          </p>
          <Button variant="secondary" size="sm" icon={Plus} onClick={addWaObserver}>Masukkan ke daftar</Button>
        </div>
      )}

      {/* Tanpa data yang termuat, menyimpan akan mengosongkan pengaturan di server. */}
      {flightLoaded && (
        <form onSubmit={handleSaveFlightDefaults}>
          <FormCard
            title="Flight Document"
            subtitle="Nilai bawaan form, webhook, dan sumber aset."
            actions={<Button type="submit" variant="success" size="sm" icon="fas fa-save" loading={savingFlightDefaults}>Simpan</Button>}
            bodyClassName="space-y-6"
          >
            <FlightDefaultsFields value={flightDefaults} onChange={setFlightDefaults} />
            <FlightAssetConfigs value={flightDefaults} onChange={setFlightDefaults} onReset={handleResetAssets} />
          </FormCard>
        </form>
      )}

      {panelOpen && (
        <AdminFormPanel title={isEditing ? 'Edit Webhook' : 'Tambah Webhook'} onClose={closePanel} onSubmit={handleSubmit} saving={isSaving}>
          <Field label="Nama" htmlFor="wh-name" required hint="Untuk kirim TAF, METAR & Aerodrome Warning, nama harus memuat GTS. Pakai GTS TAF, GTS METAR, dan GTS AERODROME bila webhook-nya terpisah. Untuk kirim Met Report ke WA, nama harus memuat OBSERVER.">
            <input id="wh-name" required value={formData.name} onChange={setField('name')} placeholder="Contoh: Grup WhatsApp Staklim" className={fieldClass()} />
          </Field>
          <Field label="URL" htmlFor="wh-url" required>
            <input id="wh-url" type="url" required value={formData.url} onChange={setField('url')} placeholder="https://..." className={fieldClass({ mono: true })} />
          </Field>
          <Field label="Status" htmlFor="wh-status">
            <select id="wh-status" value={formData.status} onChange={setField('status')} className={fieldClass()}>
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
            </select>
          </Field>
        </AdminFormPanel>
      )}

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
