import React, { useCallback, useEffect, useState } from 'react';
import api from '@/api/client';
import { useDataChange } from '@/hooks/useRealtime';
import CurrentConditions from './CurrentConditions';
import ShiftRecap from './ShiftRecap';

/** Kondisi terkini dan rekap dinas, di bawah Papan Produksi mode Observer. */
export default function ObserverPanels() {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => api.getObserverSummary()
    .then((res) => { setSummary(res); setError(''); })
    .catch((err) => setError(err.message || 'Gagal memuat kondisi terkini.')), []);
  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);
  useDataChange(['metar', 'taf', 'jadwal', 'produk'], load, { includeOwn: true });

  return (
    <div className="@container mt-3 space-y-3">
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {summary ? (
        <div className="grid gap-3 @3xl:grid-cols-2">
          <CurrentConditions data={summary.kondisi} generatedAt={summary.generatedAt} />
          <ShiftRecap data={summary.rekap} />
        </div>
      ) : !error && <div className="h-56 animate-pulse rounded-2xl bg-sunken" />}
    </div>
  );
}
