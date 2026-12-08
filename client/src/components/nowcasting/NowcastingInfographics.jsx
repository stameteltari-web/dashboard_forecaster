import React, { useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import { Download, CloudLightning, CloudRain, Wind, Copy, Check, X } from 'lucide-react';
import NowcastingMapSvg from './NowcastingMapSvg';
import {
  formatHariTanggalIndo,
  formatTanggalIndo,
  groupsToSelectionSet,
  buildNowcastingTexts,
} from '../../utils/nowcastingHelpers';

function WeatherDiamondIcon({ fenomena = '' }) {
  const f = fenomena.toLowerCase();
  const hasRain = f.includes('hujan');
  const hasLightning = f.includes('kilat') || f.includes('petir');
  const hasWind = f.includes('angin');

  let IconComp = CloudLightning;
  if (hasWind && !hasRain && !hasLightning) IconComp = Wind;
  else if (hasRain && !hasLightning) IconComp = CloudRain;

  return (
    <div
      style={{
        width: 118,
        height: 118,
        transform: 'rotate(45deg)',
        borderRadius: 18,
        border: '5px solid #FFFFFF',
        background: '#091f42',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 8px 20px rgba(0,0,0,0.35)',
        margin: '18px auto',
      }}
    >
      <div style={{ transform: 'rotate(-45deg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <IconComp size={56} color="#FFFFFF" strokeWidth={2} />
      </div>
    </div>
  );
}

function InfographicHeader({ wilayah }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', position: 'relative', zIndex: 2 }}>
      <div
        style={{
          background: '#A4E20B',
          borderTopRightRadius: 48,
          borderBottomRightRadius: 48,
          padding: '12px 36px 12px 24px',
          display: 'flex',
          alignItems: 'center',
          gap: 18,
          minWidth: 620,
          boxShadow: '0 4px 16px rgba(0,0,0,0.25)',
        }}
      >
        <div
          style={{
            background: '#FFFFFF',
            borderRadius: 12,
            padding: '4px 10px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <img src="/bmkg-logo.png" alt="BMKG" style={{ height: 62, width: 'auto', objectFit: 'contain' }} />
        </div>
        <div style={{ color: '#0F172A', lineHeight: 1.15 }}>
          <div style={{ fontSize: 27, fontWeight: 800, letterSpacing: '0.5px', textTransform: 'uppercase' }}>
            PERINGATAN DINI CUACA
          </div>
          <div style={{ fontSize: 27, fontWeight: 800, letterSpacing: '0.5px', textTransform: 'uppercase' }}>
            WILAYAH {String(wilayah || 'NUSA TENGGARA TIMUR').toUpperCase()}
          </div>
        </div>
      </div>

      <svg width="260" height="115" viewBox="0 0 260 115" style={{ opacity: 0.16, marginRight: 20 }}>
        <rect x="60" y="10" width="160" height="90" rx="14" fill="none" stroke="#FFFFFF" strokeWidth="3" />
        <circle cx="140" cy="55" r="28" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="5 4" />
        <path d="M20 35 L48 22 L48 58 L20 45 Z" fill="#FFFFFF" />
        <polygon points="185,95 215,95 200,68" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
      </svg>
    </div>
  );
}

function InfographicFooter({ footerWeb, footerSosmed, footerCallCenter }) {
  return (
    <div
      style={{
        height: 52,
        background: '#A4E20B',
        color: '#0F172A',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 28,
        fontSize: 22,
        fontWeight: 700,
        letterSpacing: '0.3px',
      }}
    >
      <span>{footerWeb || 'www.bmkg.go.id'}</span>
      <span style={{ opacity: 0.5 }}>|</span>
      <span>𝕏 ◉ ▶ {footerSosmed || 'infoBMKG'}</span>
      <span style={{ opacity: 0.5 }}>|</span>
      <span>☎ {footerCallCenter || 'call center 196'}</span>
    </div>
  );
}

function Slide1Canvas({ innerRef, form, mapData, peringatanSet, meluasSet, footerWeb, footerSosmed, footerCallCenter }) {
  const hariTgl = formatHariTanggalIndo(form.tgl_id);
  const zona = form.zona_waktu || 'WITA';
  return (
    <div
      ref={innerRef}
      style={{
        width: 1080,
        height: 1080,
        background: 'linear-gradient(155deg, #0b2246 0%, #0e3265 55%, #081c3a 100%)',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div style={{ paddingTop: 22 }}>
        <InfographicHeader wilayah={form.wilayah} />
      </div>

      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 24px 18px 16px',
          gap: 16,
        }}
      >
        <div style={{ width: 715, height: 830, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <NowcastingMapSvg
            geojson={mapData?.geojson}
            meta={mapData?.meta}
            peringatanSet={peringatanSet}
            meluasSet={meluasSet}
            width={710}
            height={670}
          />
        </div>

        <div
          style={{
            width: 310,
            height: 760,
            borderRadius: 28,
            border: '3px solid #FFFFFF',
            background: 'rgba(6, 22, 49, 0.78)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            overflow: 'hidden',
            boxShadow: '0 12px 30px rgba(0,0,0,0.35)',
          }}
        >
          <div style={{ padding: '16px 14px 0 14px' }}>
            <div
              style={{
                background: '#FFE600',
                color: '#0F172A',
                borderRadius: 999,
                padding: '10px 14px',
                textAlign: 'center',
                fontSize: 20,
                fontWeight: 800,
              }}
            >
              {hariTgl || '-'}
            </div>
          </div>

          <div style={{ textAlign: 'center', color: '#FFFFFF', marginTop: 14 }}>
            <div style={{ fontSize: 25, fontWeight: 500, lineHeight: 1.25 }}>
              Masa Berlaku
              <br />
              Peringatan Dini
            </div>
          </div>

          <div
            style={{
              background: '#FFFFFF',
              color: '#475569',
              padding: '12px 10px',
              textAlign: 'center',
              fontSize: 26,
              fontWeight: 800,
              letterSpacing: '0.5px',
            }}
          >
            {form.jam_berlaku || '00:00'} - {form.jam_berakhir || '03:00'} {zona}
          </div>

          <div style={{ padding: '12px 16px', textAlign: 'center', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <WeatherDiamondIcon fenomena={form.fenomena} />
            <div style={{ color: '#FFFFFF', fontSize: 20, fontWeight: 500, marginTop: 14, lineHeight: 1.3 }}>
              Potensi Terjadi {form.fenomena || 'Cuaca Ekstrem'}
            </div>
          </div>

          <div
            style={{
              borderTop: '2px solid rgba(255,255,255,0.45)',
              padding: '18px 18px 22px 18px',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              color: '#FFFFFF',
              fontSize: 17,
              fontWeight: 600,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ width: 22, height: 22, borderRadius: 999, background: '#FF9900', display: 'inline-block', flexShrink: 0 }} />
              <span>Wilayah Peringatan Dini</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ width: 22, height: 22, borderRadius: 999, background: '#FFFF00', display: 'inline-block', flexShrink: 0 }} />
              <span>Wilayah Potensi Meluas</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ width: 22, height: 22, borderRadius: 999, background: '#22FF00', display: 'inline-block', flexShrink: 0 }} />
              <span>Wilayah Tidak Terdampak</span>
            </div>
          </div>
        </div>
      </div>

      <InfographicFooter
        footerWeb={footerWeb}
        footerSosmed={footerSosmed}
        footerCallCenter={footerCallCenter}
      />
    </div>
  );
}

function Slide2Canvas({ innerRef, form, footerWeb, footerSosmed, footerCallCenter }) {
  const tglIndo = formatTanggalIndo(form.tgl_id);
  const modePrefix = form.product_mode === 'UPDATE' ? 'UPDATE ' : '';
  const verbPhrase = form.product_mode === 'UPDATE' ? 'masih berpotensi terjadi' : 'berpotensi terjadi';
  const zona = form.zona_waktu || 'WITA';
  const validPeringatan = (form.peringatan_json || []).filter((g) => g.kecamatan?.length > 0);
  const validMeluas = (form.meluas_json || []).filter((g) => g.kecamatan?.length > 0);

  return (
    <div
      ref={innerRef}
      style={{
        width: 1080,
        height: 1080,
        background: 'linear-gradient(155deg, #0b2246 0%, #0e3265 55%, #081c3a 100%)',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div style={{ paddingTop: 22 }}>
        <InfographicHeader wilayah={form.wilayah} />
      </div>

      <div style={{ flex: 1, padding: '16px 38px 28px 38px', display: 'flex' }}>
        <div
          style={{
            width: '100%',
            borderRadius: 40,
            border: '4px solid #FFFFFF',
            background: 'rgba(7, 24, 52, 0.52)',
            padding: '42px 46px',
            color: '#FFFFFF',
            fontSize: 22,
            lineHeight: 1.5,
            fontWeight: 600,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            overflow: 'hidden',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            <div>
              <span style={{ color: '#FFE600', fontWeight: 700 }}>
                {modePrefix}Peringatan Dini Cuaca Wilayah {form.wilayah || 'Nusa Tenggara Timur'}
              </span>{' '}
              tgl {tglIndo} pkl.{form.jam_buat || '00:00'} {zona} {verbPhrase}{' '}
              {form.fenomena || 'Hujan Lebat'} pada pkl.{form.jam_berlaku || '00:10'} {zona} di{' '}
              {validPeringatan.length === 0 ? (
                <span>-</span>
              ) : (
                validPeringatan.map((g, idx) => (
                  <span key={g.kabupaten}>
                    <span style={{ color: '#FFE600', fontWeight: 700 }}>{g.kabupaten}:</span>{' '}
                    {g.kecamatan.join(', ')}
                    {idx === validPeringatan.length - 1 ? ', dan sekitarnya.' : ', '}
                  </span>
                ))
              )}
            </div>

            {validMeluas.length > 0 && (
              <div>
                <span style={{ color: '#FFE600', fontWeight: 700 }}>Dan dapat meluas ke</span> wilayah{' '}
                {validMeluas.map((g, idx) => (
                  <span key={g.kabupaten}>
                    <span style={{ color: '#FFE600', fontWeight: 700 }}>{g.kabupaten}:</span>{' '}
                    {g.kecamatan.join(', ')}
                    {idx === validMeluas.length - 1 ? ', dan sekitarnya.' : ', '}
                  </span>
                ))}
              </div>
            )}

            <div style={{ color: '#FFE600', fontWeight: 700 }}>
              Kondisi ini diperkirakan masih dapat berlangsung hingga pkl. {form.jam_berakhir || '03:00'} {zona}
            </div>

            <div style={{ color: '#FFFFFF', fontWeight: 600, marginTop: 4 }}>
              {form.unit_organisasi || `Prakirawan BMKG - ${form.wilayah || 'Nusa Tenggara Timur'}`}
            </div>
          </div>
        </div>
      </div>

      <InfographicFooter
        footerWeb={footerWeb}
        footerSosmed={footerSosmed}
        footerCallCenter={footerCallCenter}
      />
    </div>
  );
}

export default function NowcastingResultModal({
  isOpen,
  onClose,
  form,
  mapData,
  settings = {},
}) {
  const slide1CaptureRef = useRef(null);
  const slide2CaptureRef = useRef(null);
  const [activeSlide, setActiveSlide] = useState(1);
  const [textMode, setTextMode] = useState('wa');
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const peringatanSet = groupsToSelectionSet(form.peringatan_json);
  const meluasSet = groupsToSelectionSet(form.meluas_json);
  const { narrative_wa, narrative_plain } = buildNowcastingTexts(form);
  const displayedText = textMode === 'wa' ? narrative_wa : narrative_plain;

  const footerWeb = settings.footerWeb || 'www.bmkg.go.id';
  const footerSosmed = settings.footerSosmed || 'infoBMKG';
  const footerCallCenter = settings.footerCallCenter || 'call center 196';

  const captureAndDownload = async (el, filename) => {
    const canvas = await html2canvas(el, {
      scale: 1,
      width: 1080,
      height: 1080,
      useCORS: true,
      backgroundColor: '#0b2246',
    });
    const url = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadBoth = async () => {
    if (!slide1CaptureRef.current || !slide2CaptureRef.current) return;
    setDownloading(true);
    try {
      const base = `Nowcasting_${form.tgl_id || 'BMKG'}_${String(form.jam_berlaku || '').replace(':', '')}`;
      await captureAndDownload(slide1CaptureRef.current, `${base}_Slide1_Peta.png`);
      await new Promise((r) => setTimeout(r, 350));
      await captureAndDownload(slide2CaptureRef.current, `${base}_Slide2_Narasi.png`);
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(displayedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      {/* Hidden full-res 1080x1080 capture targets for reliable dual PNG export */}
      <div style={{ position: 'fixed', left: '-99999px', top: 0, pointerEvents: 'none' }} aria-hidden="true">
        <Slide1Canvas
          innerRef={slide1CaptureRef}
          form={form}
          mapData={mapData}
          peringatanSet={peringatanSet}
          meluasSet={meluasSet}
          footerWeb={footerWeb}
          footerSosmed={footerSosmed}
          footerCallCenter={footerCallCenter}
        />
        <Slide2Canvas
          innerRef={slide2CaptureRef}
          form={form}
          footerWeb={footerWeb}
          footerSosmed={footerSosmed}
          footerCallCenter={footerCallCenter}
        />
      </div>

      {/* Unified Single Card Modal */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-6xl w-full overflow-hidden my-auto">
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
          <div>
            <h2 className="text-sm font-black text-[#182168] uppercase tracking-wider">
              Hasil Infografis & Teks Nowcasting
            </h2>
            <p className="text-[11px] text-slate-500">
              Data telah tersimpan di Arsip. Unduh kedua infografis atau salin teks siap kirim.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadBoth}
              disabled={downloading}
              className="px-4 py-2 rounded-xl bg-[#1A499A] hover:bg-[#182168] text-white text-xs font-black flex items-center gap-1.5 shadow-sm transition disabled:opacity-50"
            >
              <Download size={14} />
              {downloading ? 'Mengunduh 2 Slide...' : 'Download Kedua Infografis (PNG)'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-200/70 hover:bg-slate-300 text-slate-700 transition"
              title="Tutup"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Single Card Body: Left = Slide Preview with 1/2 Nav, Right = Copyable Text with WA/Polos Nav */}
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
          {/* LEFT: INFOGRAPHIC PREVIEW + SLIDE SWITCHER */}
          <div className="lg:col-span-6 p-4 sm:p-5 space-y-3 bg-slate-50/50">
            <div className="flex items-center justify-between">
              <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
                <button
                  type="button"
                  onClick={() => setActiveSlide(1)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black transition ${
                    activeSlide === 1 ? 'bg-[#182168] text-white shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Slide 1 — Peta
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSlide(2)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black transition ${
                    activeSlide === 2 ? 'bg-[#182168] text-white shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Slide 2 — Narasi
                </button>
              </div>
              <span className="text-[11px] font-bold text-slate-400">1080 × 1080 px</span>
            </div>

            <div className="w-full max-w-[490px] mx-auto aspect-square overflow-hidden rounded-2xl border border-slate-200 bg-[#0b2246] shadow-sm relative">
              <div
                style={{
                  width: 1080,
                  height: 1080,
                  transform: 'scale(var(--nc-modal-scale, 0.453))',
                  transformOrigin: 'top left',
                }}
                className="[--nc-modal-scale:0.30] sm:[--nc-modal-scale:0.453]"
              >
                {activeSlide === 1 ? (
                  <Slide1Canvas
                    form={form}
                    mapData={mapData}
                    peringatanSet={peringatanSet}
                    meluasSet={meluasSet}
                    footerWeb={footerWeb}
                    footerSosmed={footerSosmed}
                    footerCallCenter={footerCallCenter}
                  />
                ) : (
                  <Slide2Canvas
                    form={form}
                    footerWeb={footerWeb}
                    footerSosmed={footerSosmed}
                    footerCallCenter={footerCallCenter}
                  />
                )}
              </div>
            </div>
          </div>

          {/* RIGHT: COPYABLE TEXT WITH WHATSAPP / POLOS SWITCHER */}
          <div className="lg:col-span-6 p-4 sm:p-5 flex flex-col justify-between space-y-3">
            <div className="space-y-3 flex-1 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setTextMode('wa')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black transition ${
                      textMode === 'wa' ? 'bg-[#60A945] text-white shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Teks WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={() => setTextMode('plain')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black transition ${
                      textMode === 'plain' ? 'bg-[#1A499A] text-white shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Teks Polos (Perban 9)
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleCopyText}
                  className="px-3.5 py-2 rounded-xl bg-[#60A945] hover:bg-[#4e8f37] text-white text-xs font-black flex items-center gap-1.5 shadow-xs transition"
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? 'Teks Tersalin!' : 'Copy Teks'}
                </button>
              </div>

              <pre className="flex-1 p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-800 whitespace-pre-wrap font-sans leading-relaxed overflow-y-auto max-h-[440px]">
                {displayedText}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
