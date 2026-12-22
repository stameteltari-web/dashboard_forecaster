import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { SegmentedTabs } from '@/components/form';
import NowcastingHelperPage from './NowcastingHelperPage';
import UnderConstructionPage from './UnderConstructionPage';

const TABS = [
  { id: 'helper', label: 'Helper Nowcasting' },
  { id: 'nowcasting', label: 'Nowcasting', hint: 'Under Construction' },
];

/** /nowcasting: tab Helper (aktif) + tab Nowcasting lama yang tetap Under Construction. */
export default function NowcastingHubPage() {
  const [params, setParams] = useSearchParams();
  // Tautan arsip lama (/nowcasting?id=…) tetap menuju Nowcasting yang Under Construction.
  const tab = params.get('id') || params.get('view') === 'nowcasting' ? 'nowcasting' : 'helper';
  return (
    <>
      <div className="px-3 sm:px-4 mt-4">
        <SegmentedTabs size="sm" items={TABS} value={tab} onChange={(id) => setParams(id === 'helper' ? {} : { view: id }, { replace: true })} />
      </div>
      {tab === 'helper'
        ? <NowcastingHelperPage />
        : <UnderConstructionPage title="NOWCASTING" subtitle="Peringatan Dini Cuaca Ekstrem Sesaat (Perban No. 9 Tahun 2022)" iconClass="fas fa-bolt" />}
    </>
  );
}
