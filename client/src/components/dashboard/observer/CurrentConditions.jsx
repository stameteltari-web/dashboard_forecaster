import React from 'react';
import { TriangleAlert } from 'lucide-react';
import { FormCard, Badge } from '@/components/form';

const FIELDS = [
  ['wind', 'Angin'], ['vis', 'Jarak pandang'], ['weather', 'Cuaca'], ['cloud', 'Awan'],
  ['temp', 'Suhu/titik embun', '°C'], ['qnh', 'QNH', 'hPa'], ['trend', 'Trend'],
];
const jam = (iso) => `${iso.slice(11, 13)}.${iso.slice(14, 16)}`;

function age(minutes) {
  if (minutes < 1) return 'baru saja';
  if (minutes < 60) return `${minutes} menit lalu`;
  return `${Math.floor(minutes / 60)} jam${minutes % 60 ? ` ${minutes % 60} menit` : ''} lalu`;
}

/** Kondisi terkini WATT dari METAR/SPECI terakhir, TAF yang berlaku, dan warning aktif. */
export default function CurrentConditions({ data, generatedAt }) {
  const { metar, taf, warnings } = data;
  const minutes = metar ? Math.max(0, Math.round((Date.parse(generatedAt) - Date.parse(metar.at)) / 60000)) : 0;
  return (
    <FormCard
      title="Kondisi terkini WATT"
      className="h-full"
      actions={metar && <Badge tone={minutes > 60 ? 'warning' : 'neutral'}>{metar.type} {jam(metar.at)}Z, {age(minutes)}</Badge>}
    >
      {!metar ? <p className="text-sm text-ink-soft">Belum ada METAR dalam 24 jam terakhir.</p> : (
        <>
          {metar.fields && (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              {FIELDS.map(([key, label, unit]) => (
                <div key={key} className="min-w-0">
                  <dt className="text-xs text-ink-soft">{label}</dt>
                  <dd className="break-words text-sm font-semibold text-ink">{metar.fields[key] ? `${metar.fields[key]}${unit ? ` ${unit}` : ''}` : '-'}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="mt-4 break-words font-mono text-sm text-ink">{metar.sandi}</p>
          {metar.errors > 0 && <p className="mt-1 text-xs font-semibold text-red-700">Ada {metar.errors} galat pada sandi ini.</p>}
        </>
      )}
      <div className="mt-4 space-y-2 border-t border-line pt-3">
        <p className="text-sm text-ink-soft">
          {taf ? <><span className="font-semibold text-ink">TAF {taf.slot}</span>{taf.forecaster && ` oleh ${taf.forecaster}`}</> : 'Belum ada TAF yang berlaku di Data TAF.'}
        </p>
        {taf && <p className="whitespace-pre-line break-words font-mono text-xs text-ink">{taf.sandi}</p>}
        {warnings.map((w) => (
          <p key={w} className="flex items-start gap-2 text-sm font-semibold text-red-700"><TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> {w}</p>
        ))}
        {!warnings.length && <p className="text-sm text-ink-soft">Tidak ada AD/WS WRNG aktif.</p>}
      </div>
    </FormCard>
  );
}
