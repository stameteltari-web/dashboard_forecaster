import React from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPinned } from 'lucide-react';
import { Button } from '@/components/form';
import UnderConstructionPage from './UnderConstructionPage';

/** /nowcasting: form Nowcasting tetap Under Construction. Helper pindah ke Tools (/helper-nowcasting); alamat lama tetap menunjukkan jalannya. */
export default function NowcastingHubPage() {
  const navigate = useNavigate();
  return (
    <>
      <div className="mx-3 sm:mx-4 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#4D99D3]/30 bg-[#4D99D3]/10 px-4 py-2.5">
        <p className="text-sm text-[#182168]">Helper Nowcasting (teks peringatan dini → peta kecamatan) sekarang ada di menu Tools.</p>
        <Button size="sm" icon={MapPinned} onClick={() => navigate('/helper-nowcasting')}>Buka Helper Nowcasting</Button>
      </div>
      <UnderConstructionPage title="NOWCASTING" subtitle="Peringatan Dini Cuaca Ekstrem Sesaat (Perban No. 9 Tahun 2022)" iconClass="fas fa-bolt" />
    </>
  );
}
