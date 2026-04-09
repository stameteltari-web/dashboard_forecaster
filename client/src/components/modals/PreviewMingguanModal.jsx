import React from 'react';
import { PreviewModal } from '../Modals';
import { islandGroups, getWeeklyPeriods, formatDateID } from '../../utils/wilayahHelpers';

export default function PreviewMingguanModal({ 
  isOpen, 
  onClose, 
  onDownload, 
  date, 
  forecaster, 
  weatherData, 
  pantauanPoints, 
  peringatanPoints,
  statusQC = 'NEED QC'
}) {
  if (!isOpen) return null;

  const labels = date ? getWeeklyPeriods(date) : { p1: { label: '--' }, p2: { label: '--' } };
  const periodLabel = date 
    ? `${formatDateID(labels.p1.start)} - ${formatDateID(labels.p2.end)}` 
    : '--';

  // Format narrative points
  const pantauanArr = pantauanPoints.map(p => {
    return <div dangerouslySetInnerHTML={{ __html: `&#8226; ${p.html}` }} />;
  });
  
  const peringatanArr = peringatanPoints.map(p => {
    return <div dangerouslySetInnerHTML={{ __html: `&#8226; ${p.html}` }} />;
  });

  const now = new Date();
  const tsLabel = `DIBUAT: ${formatDateID(now)} PUKUL ${now.toTimeString().substring(0,5)} WITA`;

  return (
    <PreviewModal
      isOpen={isOpen}
      onClose={onClose}
      onDownload={onDownload}
      periodLabel={periodLabel}
      forecasterName={forecaster}
      timestampLabel={tsLabel}
      dinamikaAtm={pantauanArr}
      himbauanWaspada={peringatanArr} // Reusing the same props on the generic modal to show Peringatan Dini
      statusQC={statusQC}
    >
      {/* Override internal titles if needed, but the generic PreviewModal says "Himbauan Waspada" for the second block. 
          We'll keep it standard for now as it matches the monolith's standard layout. */}
      
      <table className="w-full text-[10px] border-collapse border border-slate-800 text-center mb-6">
        <thead>
          <tr className="bg-slate-200">
            <th className="border border-slate-800 p-2 w-1/5">WILAYAH</th>
            <th className="border border-slate-800 p-2 w-2/5">PERIODE 1<br/>{labels.p1.label}</th>
            <th className="border border-slate-800 p-2 w-2/5">PERIODE 2<br/>{labels.p2.label}</th>
          </tr>
        </thead>
        <tbody>
          {islandGroups.map(group => {
            const d = weatherData[group.id] || { p1: {}, p2: {} };
            return (
              <tr key={group.id}>
                <td className="border border-slate-800 p-2 font-bold bg-slate-50 text-left">
                  {group.label}
                </td>
                <td className="border border-slate-800 p-2 align-middle text-center leading-relaxed">
                  <PeriodPreview data={d.p1} />
                </td>
                <td className="border border-slate-800 p-2 align-middle text-center leading-relaxed">
                  <PeriodPreview data={d.p2} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </PreviewModal>
  );
}

function PeriodPreview({ data }) {
  if (!data || Object.keys(data).length === 0) return <span>-</span>;
  
  const cuaca = (data.genA && data.genA !== '-') 
    ? (data.genB && data.genB !== '-' ? `${data.genA} - ${data.genB}` : data.genA)
    : '-';
    
  let hujan = '';
  if (data.rainOn) {
      hujan = (data.rainA && data.rainA !== '-') 
        ? (data.rainB && data.rainB !== '-' ? `${data.rainA} - ${data.rainB}` : data.rainA)
        : '';
  }

  const ex = [];
  if (data.petir) ex.push('Petir');
  if (data.angin) ex.push('Angin Kencang');
  const ekstra = ex.length > 0 ? ex.join(' & ') : '';

  return (
    <div className="space-y-1">
      <div><b>Umum:</b> {cuaca}</div>
      {hujan && <div><b>Potensi:</b> {hujan}</div>}
      {ekstra && <div className="text-red-600 font-bold italic">Waspada: {ekstra}</div>}
    </div>
  );
}
