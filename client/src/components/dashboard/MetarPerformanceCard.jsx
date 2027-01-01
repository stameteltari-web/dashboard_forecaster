import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import api from '@/api/client';
import { FormCard } from '@/components/form';
import { useAuth } from '@/context/AuthContext';
import { nameOf } from '@/utils/userRole';

/** Skor penulisan sandi METAR/SPECI milik akun yang login, bulan ini. */
export default function MetarPerformanceCard() {
  const { user } = useAuth();
  const name = nameOf(user);
  const [state, setState] = useState({ loading: true, row: null, error: '' });
  const month = new Date().toISOString().slice(0, 7);
  useEffect(() => {
    let alive = true;
    api.getMetarQuality({ year: month.slice(0, 4), month, observer: name })
      .then((res) => alive && setState({ loading: false, error: '', row: res.summary.find((r) => r.name.trim().toLowerCase() === name.trim().toLowerCase()) || null }))
      .catch((err) => alive && setState({ loading: false, row: null, error: err.message || 'Gagal memuat performa METAR.' }));
    return () => { alive = false; };
  }, [name, month]);
  const { row } = state;
  return (
    <FormCard
      title="Performa METAR saya"
      padding="p-4"
      actions={<Link to="/profile?tab=performa" className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">Detail <ArrowRight size={13} aria-hidden="true" /></Link>}
    >
      {row ? (
        <div className="flex items-center gap-4">
          <p className="font-mono text-3xl font-semibold tabular-nums text-ink">{row.score.toFixed(1)}</p>
          <p className="text-sm text-ink-soft">
            {row.cleanCount} dari {row.count} laporan bulan ini tanpa temuan.
            {row.topIssue && <> Paling sering: {row.topIssue.label}.</>}
          </p>
        </div>
      ) : (
        <p className="text-sm text-ink-soft">
          {state.loading ? 'Memuat performa…' : state.error || 'Belum ada METAR atas nama Anda bulan ini. Nama Anda terisi saat mengunduh Metar Document.'}
        </p>
      )}
    </FormCard>
  );
}
