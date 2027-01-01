import React from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, FileText } from 'lucide-react';
import { FormCard, Badge, Button } from '@/components/form';

const STATE = {
  active: { tone: 'success', label: 'Sedang dinas' },
  done: { tone: 'neutral', label: 'Selesai' },
  next: { tone: 'info', label: 'Berikutnya' },
};
const wita = (iso) => new Date(Date.parse(iso) + 8 * 3600000).toISOString().slice(11, 16).replace(':', '.');

function Stat({ value, label, tone = 'text-ink' }) {
  return (
    <div>
      <p className={`font-mono text-2xl font-semibold tabular-nums ${tone}`}>{value}</p>
      <p className="text-xs text-ink-soft">{label}</p>
    </div>
  );
}

/** Pekerjaan observasi selama jam dinas akun yang login. */
export default function ShiftRecap({ data }) {
  const navigate = useNavigate();
  if (!data) {
    return (
      <FormCard title="Rekap dinas saya" className="h-full">
        <p className="text-sm text-ink-soft">Tidak ada dinas hari ini di jadwal yang sudah diterbitkan.</p>
        <Button className="mt-4" variant="secondary" size="sm" icon={CalendarDays} onClick={() => navigate('/profile?tab=jadwal')}>Lihat jadwal saya</Button>
      </FormCard>
    );
  }
  const { metar, metReport, doc } = data;
  const st = STATE[data.state];
  return (
    <FormCard title="Rekap dinas saya" subtitle={`Shift ${data.label}, ${wita(data.start)}–${wita(data.end)} WITA`} className="h-full" actions={<Badge tone={st.tone}>{st.label}</Badge>}>
      {data.state === 'next' ? <p className="text-sm text-ink-soft">Rekap terisi setelah dinas dimulai.</p> : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat value={metar.total} label={metar.speci ? `METAR/SPECI (${metar.speci} SPECI)` : 'METAR/SPECI'} />
            <Stat value={metar.mine} label="atas nama saya" />
            <Stat value={metar.errors} label="ada galat" tone={metar.errors ? 'text-red-700' : 'text-ink'} />
            <Stat value={metReport ? metReport.mine : '-'} label={metReport ? `Met Report saya${metReport.total ? `, dari ${metReport.total}` : ''}` : 'Met Report belum siap'} />
          </div>
          <p className="mt-4 text-sm text-ink-soft">
            {metar.unassigned ? `${metar.unassigned} METAR/SPECI belum punya observer. Terisi sendiri saat Metar Document diunduh.` : metar.total ? 'Semua METAR/SPECI jam dinas ini sudah punya observer.' : 'Belum ada METAR/SPECI pada jam dinas ini.'}
          </p>
          <Button className="mt-4" size="sm" variant={data.state === 'done' && metar.unassigned ? 'primary' : 'secondary'} icon={FileText} onClick={() => navigate(doc.to, { state: doc.state })}>Buat Metar Document</Button>
        </>
      )}
    </FormCard>
  );
}
