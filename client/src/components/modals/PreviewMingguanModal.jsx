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
  pantauanData, 
  peringatanPoints,
  statusQC = 'NEED QC'
}) {
  if (!isOpen) return null;

  const labels = date ? getWeeklyPeriods(date) : { p1: { label: '--' }, p2: { label: '--' } };
  const periodLabel = date 
    ? `${formatDateID(labels.p1.start)} - ${formatDateID(labels.p2.end)}` 
    : '--';

  const formatPantauan = () => {
    if (!pantauanData) return [];
    const d = pantauanData;
    
    const items = [];
    
    // 1. Musim (a)
    if (d.musim) items.push({ html: d.musim });

    // 2. Regional Atmospheric Dynamic (b)
    if (d.regional) items.push({ html: d.regional });

    // 3. Significant Weather (g)
    if (d.sigWeather && d.sigWeather.length > 0) {
      const gHtml = d.sigWeather.map(pt => `&#8226; ${pt}`).join('<br/>');
      items.push({ html: gHtml });
    }

    // 4. Kelembaban (c)
    if (d.kelembaban) items.push({ html: d.kelembaban });

    // 5. Suhu Muka laut (d)
    const smlText = `Suhu muka laut di wilayah NTT umumnya berkisar antara ${d.suhuLaut.min}°C – ${d.suhuLaut.max}°C dengan anomali suhu muka laut di wilayah NTT berkisar antara ${d.suhuLaut.anomaliMin}°C hingga ${d.suhuLaut.anomaliMax}°C.`;
    items.push({ html: smlText });

    // 6. Tekanan udara (e)
    const tekaText = `Tekanan udara di wilayah Indonesia pada umumnya berkisar antara ${d.tekanan.indoMin} – ${d.tekanan.indoMax} hPa. Tekanan udara di wilayah Asia berkisar antara ${d.tekanan.asiaMin} – ${d.tekanan.asiaMax} hPa, sedangkan di wilayah Australia berkisar antara ${d.tekanan.ausMin} hPa – ${d.tekanan.ausMax} hPa.`;
    items.push({ html: tekaText });

    // 7. General Condition (f)
    const genCuaca = (d.general.cuacaA && d.general.cuacaA !== '-')
      ? (d.general.cuacaB && d.general.cuacaB !== '-' ? `${d.general.cuacaA} – ${d.general.cuacaB}` : d.general.cuacaA)
      : '-';
    
    let genPotensi = '';
    if (d.general.potensiOn) {
      const pRange = (d.general.potensiA && d.general.potensiA !== '-')
        ? (d.general.potensiB && d.general.potensiB !== '-' ? `${d.general.potensiA} – ${d.general.potensiB}` : d.general.potensiA)
        : '';
      
      const ex = [];
      if (d.general.petir) ex.push('petir');
      if (d.general.angin) ex.push('angin kencang');
      const ekstra = ex.length > 0 ? ` disertai ${ex.join(' dan ')}` : '';

      if (pRange) genPotensi = ` dan ada potensi ${pRange} di ${d.general.lokasi}${ekstra}`;
    }

    const genText = `Kondisi cuaca secara umum ${genCuaca}${genPotensi}. Suhu udara berkisar dari ${d.general.suhuMin} – ${d.general.suhuMax}°C, kelembaban udara berkisar antara ${d.general.lembapMin} – ${d.general.lembapMax}%.`;
    items.push({ html: genText });

    return items.map((item, idx) => (
      <div key={idx} className="mb-2">
        <b>{idx + 1}.</b> <span dangerouslySetInnerHTML={{ __html: item.html }} />
      </div>
    ));
  };

  const peringatanArr = peringatanPoints.map((p, idx) => {
    return <div key={idx} dangerouslySetInnerHTML={{ __html: `&#8226; ${p.html}` }} />;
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
      dinamikaAtm={formatPantauan()}
      himbauanWaspada={peringatanArr}
      statusQC={statusQC}
    >
      <table className="w-full text-[10px] border-collapse text-center mb-6" style={{ border: '1px solid #1e293b' }}>
        <thead>
          <tr style={{ backgroundColor: '#e2e8f0' }}>
            <th className="p-2 w-1/5" style={{ border: '1px solid #1e293b' }}>WILAYAH</th>
            <th className="p-2 w-2/5" style={{ border: '1px solid #1e293b' }}>PERIODE 1<br/>{labels.p1.label}</th>
            <th className="p-2 w-2/5" style={{ border: '1px solid #1e293b' }}>PERIODE 2<br/>{labels.p2.label}</th>
          </tr>
        </thead>
        <tbody>
          {islandGroups.map(group => {
            const d = weatherData[group.id] || { p1: {}, p2: {} };
            return (
              <tr key={group.id}>
                <td className="p-2 font-bold text-left" style={{ border: '1px solid #1e293b', backgroundColor: '#f8fafc' }}>
                  {group.label}
                </td>
                <td className="p-2 align-middle text-center leading-relaxed whitespace-pre-line" style={{ border: '1px solid #1e293b' }}>
                  <PeriodPreview data={d.p1} />
                </td>
                <td className="p-2 align-middle text-center leading-relaxed whitespace-pre-line" style={{ border: '1px solid #1e293b' }}>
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
    
  let hujanText = '';
  if (data.rainOn) {
      const hujanRange = (data.rainA && data.rainA !== '-') 
        ? (data.rainB && data.rainB !== '-' ? `${data.rainA} - ${data.rainB}` : data.rainA)
        : '';
      
      const ex = [];
      if (data.petir) ex.push('petir');
      if (data.angin) ex.push('angin kencang');
      const ekstra = ex.length > 0 ? ` disertai ${ex.join(' dan ')}` : '';
      
      if (hujanRange) {
        hujanText = `\nBerpotensi Hujan ${hujanRange}${ekstra}`;
      }
  }

  return (
    <span className="text-[9px]">
      Umumnya {cuaca}.{hujanText}
    </span>
  );
}
