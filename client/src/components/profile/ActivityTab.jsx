import React, { useEffect, useState } from 'react';
import api from '@/api/client';
import { FormCard, Button } from '@/components/form';

const TZ = { timeZone: 'Asia/Makassar' };
const day = (iso) => new Date(iso).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', ...TZ });
const time = (iso) => new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', ...TZ });

/** Aksi akun sendiri dari audit log. */
export default function ActivityTab() {
  const [state, setState] = useState({ items: [], page: 0, hasMore: false, loading: true, error: '' });
  const load = (page) => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    return api.getMyActivity(page)
      .then((r) => setState((s) => ({ items: page === 1 ? r.items : [...s.items, ...r.items.filter((i) => !s.items.some((x) => x.id === i.id))], page, hasMore: r.hasMore, loading: false, error: '' })))
      .catch((err) => setState((s) => ({ ...s, loading: false, error: err.message || 'Gagal memuat aktivitas.' })));
  };
  useEffect(() => { load(1); }, []);

  const groups = [];
  for (const item of state.items) {
    const label = day(item.at);
    if (groups[groups.length - 1]?.label !== label) groups.push({ label, items: [] });
    groups[groups.length - 1].items.push(item);
  }
  return (
    <FormCard title="Aktivitas saya" subtitle="Waktu dalam WITA. Hanya Anda dan admin yang bisa melihatnya.">
      {groups.map((g) => (
        <section key={g.label} className="mb-5">
          <h4 className="font-display text-sm font-semibold text-ink">{g.label}</h4>
          <ul className="mt-1 divide-y divide-line">
            {g.items.map((i) => <li key={i.id} className="flex gap-4 py-2 text-sm text-ink"><span className="w-12 shrink-0 font-mono text-ink-soft">{time(i.at)}</span>{i.label}</li>)}
          </ul>
        </section>
      ))}
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {!state.loading && !state.error && !state.items.length && <p className="text-sm text-ink-soft">Belum ada aktivitas yang tercatat.</p>}
      {(state.loading || state.hasMore || state.error) && <Button variant="secondary" size="sm" loading={state.loading} onClick={() => load(state.error ? state.page || 1 : state.page + 1)}>{state.loading ? 'Memuat' : state.error ? 'Coba lagi' : 'Muat lebih lama'}</Button>}
    </FormCard>
  );
}
