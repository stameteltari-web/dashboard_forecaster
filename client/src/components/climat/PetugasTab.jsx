import React, { useEffect, useState } from 'react';
import { Save, UserCheck } from 'lucide-react';
import api from '@/api/client';
import { useToast } from '@/context/ToastContext';
import { Button, FormCard, fieldClass } from '@/components/form';

/** Admin memilih akun yang boleh mengisi CLIMAT. */
export default function PetugasTab({ onTersimpan }) {
  const { showToast } = useToast();
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [pilih, setPilih] = useState(new Set());
  const [cari, setCari] = useState('');
  const [menyimpan, setMenyimpan] = useState(false);

  useEffect(() => {
    api.getClimatPetugas()
      .then((res) => { setItems(res.items); setPilih(new Set(res.items.filter((x) => x.dipilih).map((x) => x.id))); })
      .catch((err) => setError(err.message || 'Gagal memuat akun.'));
  }, []);

  const simpan = async () => {
    setMenyimpan(true);
    try {
      const res = await api.saveClimatPetugas([...pilih]);
      onTersimpan(res.petugas);
      showToast('Petugas CLIMAT disimpan.', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan petugas.', 'error');
    } finally {
      setMenyimpan(false);
    }
  };
  const toggle = (id) => setPilih((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const tampilkan = (items || []).filter((x) => x.name.toLowerCase().includes(cari.trim().toLowerCase()));

  return (
    <FormCard
      title="Petugas CLIMAT"
      subtitle="Akun terpilih dan admin bisa mengisi. Akun lain hanya bisa membaca dan menyalin"
      icon={UserCheck}
      actions={<Button size="sm" variant="success" icon={Save} loading={menyimpan} disabled={!items} onClick={simpan}>Simpan Petugas</Button>}
    >
      {error && <p role="alert" className="text-sm font-semibold text-[#DD101A]">{error}</p>}
      {!items && !error && <p className="text-sm text-slate-600">Memuat…</p>}
      {items && (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <input type="search" aria-label="Cari akun" placeholder="Cari nama" className={fieldClass({ size: 'sm', className: '!w-64' })} value={cari} onChange={(e) => setCari(e.target.value)} />
            <span className="text-sm text-slate-600">{pilih.size} akun dipilih</span>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {tampilkan.map((x) => (
              <li key={x.id}>
                <label className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm text-[#182168] ${pilih.has(x.id) ? 'border-[#1A499A] bg-[#1A499A]/5' : 'border-[#E6E7E8] bg-white'}`}>
                  <input type="checkbox" className="h-4 w-4 accent-[#1A499A]" checked={pilih.has(x.id)} onChange={() => toggle(x.id)} />
                  <span className="min-w-0"><b className="block truncate font-semibold">{x.name}</b><span className="text-xs text-slate-600">{x.division || 'Tanpa divisi'}</span></span>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
    </FormCard>
  );
}
