import { useCallback, useEffect, useRef, useState } from 'react';
import api from '@/api/client';
import { useDataChange } from '@/hooks/useRealtime';

/** Jadwal akun yang login dan rekannya untuk satu bulan. data = null selama bulan itu belum termuat. */
export function useMySchedule(year, month) {
  const key = `${year}-${month}`;
  const [state, setState] = useState({ key: '', data: null, error: '' });
  const reqId = useRef(0);
  const load = useCallback(() => {
    const id = ++reqId.current;
    api.getMySchedule(month, year)
      .then((data) => { if (id === reqId.current) setState({ key, data, error: '' }); })
      .catch((err) => { if (id === reqId.current) setState({ key, data: null, error: err.message || 'Gagal memuat jadwal dinas.' }); });
  }, [key, month, year]);
  useEffect(() => { load(); }, [load]);
  useDataChange(['jadwal'], load, { includeOwn: true });
  return state.key === key ? { data: state.data, error: state.error } : { data: null, error: '' };
}
