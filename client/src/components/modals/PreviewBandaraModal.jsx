import React from 'react';
import { PreviewModal } from '../Modals';
import { BANDARA_PERIODS, buildHujanTeks, formatVis } from '../../utils/bandaraHelpers';
import { formatDateID } from '../../utils/wilayahHelpers';

export default function PreviewBandaraModal({
  isOpen,
  onClose,
  onDownload,
  date,
  forecaster,
  periods,
  warningText,
}) {
  if (!isOpen) return null;

  const periodLabel = date
    ? `PRAKIRAAN CUACA BANDARA EL TARI — ${formatDateID(new Date(date))}`
    : '--';

  const now = new Date();
  const tsLabel = `DIBUAT: ${formatDateID(now)} PUKUL ${now.toTimeString().substring(0, 5)} WITA`;

  // Warning section as "Himbauan"
  const warningArr = warningText
    ? warningText.split('\n').map((line, i) => (
        <div key={i} className="font-medium mb-1">
          {line}
        </div>
      ))
    : [<div key="w" className="font-medium">Nihil</div>];

  return (
    <PreviewModal
      isOpen={isOpen}
      onClose={onClose}
      onDownload={onDownload}
      periodLabel={periodLabel}
      forecasterName={forecaster}
      timestampLabel={tsLabel}
      dinamikaAtm={[]}
      himbauanWaspada={warningArr}
    >
      {/* Main data table — 4 periods as columns */}
      <table
        className="w-full text-[10px] border-collapse text-center mb-6"
        style={{ border: '1px solid #000000' }}
      >
        <thead>
          <tr style={{ backgroundColor: '#e2e8f0' }}>
            <th className="p-2 w-[15%] text-left font-bold" style={{ border: '1px solid #000000' }}>
              PARAMETER
            </th>
            {BANDARA_PERIODS.map(p => (
              <th
                key={p.id}
                className="p-2 font-bold"
                style={{ border: '1px solid #000000', width: '21.25%' }}
              >
                {p.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {/* Suhu */}
          <tr>
            <td className="p-2 font-bold text-left" style={{ border: '1px solid #000000', backgroundColor: '#f8fafc' }}>
              Suhu (°C)
            </td>
            {BANDARA_PERIODS.map(p => {
              const d = periods[p.id];
              return (
                <td key={p.id} className="p-2" style={{ border: '1px solid #000000' }}>
                  {d.suhu_min} – {d.suhu_max}
                </td>
              );
            })}
          </tr>

          {/* Visibility */}
          <tr>
            <td className="p-2 font-bold text-left" style={{ border: '1px solid #000000', backgroundColor: '#f8fafc' }}>
              Visibility
            </td>
            {BANDARA_PERIODS.map(p => {
              const d = periods[p.id];
              return (
                <td key={p.id} className="p-2" style={{ border: '1px solid #000000' }}>
                  {formatVis(d)}
                </td>
              );
            })}
          </tr>

          {/* Cuaca */}
          <tr>
            <td className="p-2 font-bold text-left" style={{ border: '1px solid #000000', backgroundColor: '#f8fafc' }}>
              Cuaca
            </td>
            {BANDARA_PERIODS.map(p => {
              const d = periods[p.id];
              return (
                <td key={p.id} className="p-2" style={{ border: '1px solid #000000' }}>
                  {[d.genA, d.genB].filter(v => v && v !== '-').join(' – ') || '-'}
                </td>
              );
            })}
          </tr>

          {/* Angin */}
          <tr>
            <td className="p-2 font-bold text-left" style={{ border: '1px solid #000000', backgroundColor: '#f8fafc' }}>
              Angin (Kt)
            </td>
            {BANDARA_PERIODS.map(p => {
              const d = periods[p.id];
              return (
                <td key={p.id} className="p-2" style={{ border: '1px solid #000000' }}>
                  {d.arah_min}°–{d.arah_max}° / {d.angin_min}–{d.angin_max}
                </td>
              );
            })}
          </tr>

          {/* Awan */}
          <tr>
            <td className="p-2 font-bold text-left" style={{ border: '1px solid #000000', backgroundColor: '#f8fafc' }}>
              Awan
            </td>
            {BANDARA_PERIODS.map(p => (
              <td key={p.id} className="p-2" style={{ border: '1px solid #000000' }}>
                {periods[p.id].awan || '-'}
              </td>
            ))}
          </tr>

          {/* Potensi Hujan */}
          <tr>
            <td className="p-2 font-bold text-left" style={{ border: '1px solid #000000', backgroundColor: '#f8fafc' }}>
              Potensi Hujan
            </td>
            {BANDARA_PERIODS.map(p => {
              const d = periods[p.id];
              return (
                <td key={p.id} className="p-2" style={{ border: '1px solid #000000' }}>
                  {buildHujanTeks(d)}
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>
    </PreviewModal>
  );
}
