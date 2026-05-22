import React from 'react';
import { PreviewModal } from '../Modals';
import { nttMap, warningCats, getThreeDayDates, formatDateID, formatAggregatedWilayah } from '../../utils/wilayahHelpers';

export default function PreviewHarianModal({ 
  isOpen, 
  onClose, 
  onDownload, 
  date, 
  forecaster, 
  checkboxState, 
  dinamikaPoints, 
  himbauanPoints,
  statusQC = 'NEED QC'
}) {
  if (!isOpen) return null;

  const dates = date ? getThreeDayDates(date) : [null, null, null];
  
  // Format narrative points into paragraphs
  const dinamikaArr = dinamikaPoints.map(p => {
      return <div dangerouslySetInnerHTML={{ __html: p.html }} />;
  });
  
  const himbauanArr = himbauanPoints.map(p => {
      return <div dangerouslySetInnerHTML={{ __html: p.html }} />;
  });

  const periodLabel = date 
    ? `${formatDateID(dates[0])} - ${formatDateID(dates[2])}` 
    : '--';
    
  // Format current timestamp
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
      dinamikaAtm={dinamikaArr}
      himbauanWaspada={himbauanArr}
      statusQC={statusQC}
    >
      <table className="w-full text-[10px] border-collapse text-center mb-6" style={{ border: '1px solid #000000' }}>
        <thead>
          <tr style={{ backgroundColor: '#e2e8f0' }}>
            <th className="p-2 w-[15%]" style={{ border: '1px solid #000000' }}>KATEGORI PERINGATAN</th>
            <th className="p-2 w-[28.33%]" style={{ border: '1px solid #000000' }}>HARI 1<br/>{dates[0] ? formatDateID(dates[0]) : '-'}</th>
            <th className="p-2 w-[28.33%]" style={{ border: '1px solid #000000' }}>HARI 2<br/>{dates[1] ? formatDateID(dates[1]) : '-'}</th>
            <th className="p-2 w-[28.33%]" style={{ border: '1px solid #000000' }}>HARI 3<br/>{dates[2] ? formatDateID(dates[2]) : '-'}</th>
          </tr>
        </thead>
        <tbody>
          {warningCats.map(cat => (
            <tr key={cat.id}>
              <td className="p-2 font-bold" style={{ backgroundColor: '#f8fafc', border: '1px solid #000000' }}>
                {cat.label}
              </td>
              {[1, 2, 3].map(day => {
                const checked = checkboxState[`h${day}_${cat.id}`] || [];
                const kabText = formatAggregatedWilayah(checked);
                return (
                  <td key={day} className="p-2 text-[9px] text-center align-middle leading-relaxed whitespace-pre-wrap" style={{ border: '1px solid #000000' }}>
                    {kabText || '-'}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </PreviewModal>
  );
}
