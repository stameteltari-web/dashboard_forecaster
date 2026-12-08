/**
 * Helpers for Aerodrome Warning (AD WRNG) & Wind Shear Warning (WS WRNG)
 * Compliant with ICAO Annex 3, Perka BMKG No. 13 Tahun 2015,
 * and Peraturan BMKG No. 1 Tahun 2021 (Pasal 12 & Pasal 17A).
 */

export const DEFAULT_STATION = 'WATT';
export const DEFAULT_AIRPORT_NAME = 'Bandar Udara El Tari - Kupang';

export const AD_PHENOMENA_OPTIONS = [
  { code: 'TS', label: 'Thunderstorm', desc: 'Badai Guntur / CB', category: 'convective' },
  { code: 'SQ', label: 'Squall', desc: 'Angin Kencang Mendadak', category: 'wind' },
  { code: 'SFC_WIND', label: 'Surface Wind', desc: 'Angin Permukaan Kuat', category: 'wind' },
  { code: 'GR', label: 'Hail', desc: 'Hujan Es', category: 'convective' },
  { code: 'HVY RA', label: 'Heavy Rain', desc: 'Hujan Lebat', category: 'precip' },
  { code: 'VA', label: 'Volcanic Ash', desc: 'Abu Vulkanik', category: 'hazard' },
  { code: 'VA DEPO', label: 'VA Deposition', desc: 'Endapan Abu Vulkanik', category: 'hazard' },
  { code: 'DS', label: 'Duststorm', desc: 'Badai Debu', category: 'vis' },
  { code: 'SS', label: 'Sandstorm', desc: 'Badai Pasir', category: 'vis' },
  { code: 'TC', label: 'Tropical Cyclone', desc: 'Siklon Tropis', category: 'hazard' },
  { code: 'TSUNAMI', label: 'Tsunami', desc: 'Peringatan Tsunami', category: 'hazard' },
  { code: 'TOX CHEM', label: 'Toxic Chem', desc: 'Bahan Kimia Beracun', category: 'hazard' },
];

export const WS_PHENOMENA_OPTIONS = [
  { code: 'WS', label: 'Wind Shear', desc: 'Geser Angin Signifikan' },
  { code: 'MBST', label: 'Microburst', desc: 'Microburst / Downdraft Kuat' },
];

export const WS_RUNWAY_OPTIONS = ['RWY 07', 'RWY 25', 'ALL RWY'];
export const WS_PHASE_OPTIONS = [
  { code: 'IN APCH', label: 'Approach (APCH)' },
  { code: 'IN CLIMB-OUT', label: 'Climb-Out' },
  { code: 'IN APCH AND CLIMB-OUT', label: 'Approach & Climb-Out' },
  { code: 'AT AD', label: 'At Aerodrome' },
];

export const WS_ALTITUDE_OPTIONS = ['', 'AT 500FT', 'AT 1000FT', 'SFC TO 1500FT', 'AT 300M'];

export const INTENSITY_CHANGES = [
  { code: 'NC', label: 'NC (No Change)', desc: 'Intensitas Tetap' },
  { code: 'INTSF', label: 'INTSF (Intensifying)', desc: 'Menguat / Meningkat' },
  { code: 'WKN', label: 'WKN (Weakening)', desc: 'Melemah / Berkurang' },
];

export const DISSEMINATION_CHANNELS = [
  {
    key: 'airnav_ats',
    label: 'Unit Layanan Navigasi Penerbangan (AirNav / ATC / ARO)',
    group: 'Pasal 12 ayat (2) huruf a',
  },
  {
    key: 'airport_mgmt',
    label: 'Unit Pengelola Bandar Udara (AP I / UPBU)',
    group: 'Pasal 12 ayat (2) huruf a',
  },
  {
    key: 'aftn_amhs_vpn',
    label: 'AFTN / AMHS / VSAT / VPN BMKG',
    group: 'Pasal 12 ayat (2) huruf b',
  },
  {
    key: 'internet_wa',
    label: 'Internet (WhatsApp Group / Email / Web Aviation)',
    group: 'Pasal 12 ayat (2) huruf b',
  },
  {
    key: 'phone',
    label: 'Telepon / Hotline Operasional',
    group: 'Pasal 12 ayat (2) huruf b',
  },
];

export function pad2(n) {
  return String(n).padStart(2, '0');
}

/** Format Date or ISO string to DDHHMM in UTC */
export function formatIcaoDdHhMm(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '------';
  return `${pad2(d.getUTCDate())}${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}`;
}

/** Format Date or ISO string to HHMMZ in UTC */
export function formatIcaoHhMmZ(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '----Z';
  return `${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}Z`;
}

/** Format Date to YYYY-MM-DD in UTC */
export function getUtcDateString(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/** Format Date to datetime-local input value in UTC (YYYY-MM-DDTHH:mm) */
export function toUtcInputValue(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}T${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

/** Parse UTC datetime-local input string (YYYY-MM-DDTHH:mm) to Date */
export function fromUtcInputValue(str) {
  if (!str) return null;
  const d = new Date(`${str}:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Check Pasal 17A PerBMKG No. 1/2021 operational hours (UTC) */
export function checkAirportOperationalHours(dateObj, opsConfig) {
  if (!opsConfig || opsConfig.is24H) {
    return { ok: true, label: 'Operasional 24 Jam (H24)' };
  }
  const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
  if (Number.isNaN(d.getTime())) return { ok: true, label: '-' };

  const curMins = d.getUTCHours() * 60 + d.getUTCMinutes();
  const [sh, sm] = String(opsConfig.startUtc || '22:00').split(':').map(Number);
  const [eh, em] = String(opsConfig.endUtc || '14:00').split(':').map(Number);
  const startMins = sh * 60 + (sm || 0);
  const endMins = eh * 60 + (em || 0);

  const inRange = startMins <= endMins
    ? curMins >= startMins && curMins <= endMins
    : curMins >= startMins || curMins <= endMins;

  return {
    ok: inRange,
    label: inRange
      ? `Dalam Jam Operasional (${opsConfig.startUtc}–${opsConfig.endUtc} UTC)`
      : `Di Luar Jam Operasional (${opsConfig.startUtc}–${opsConfig.endUtc} UTC)`,
  };
}

/** Format remaining duration between now and validTo */
export function formatRemainingTime(validToIso, nowMs = Date.now()) {
  const endMs = new Date(validToIso).getTime();
  if (Number.isNaN(endMs)) return '-';
  const diff = endMs - nowMs;
  if (diff <= 0) return 'Kedaluwarsa';
  const totalMins = Math.floor(diff / 60000);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return hrs > 0 ? `Sisa ${hrs}j ${mins}m` : `Sisa ${mins}m`;
}

/** Build ICAO Annex 3 Aerodrome Warning (AD WRNG) message with WMO Heading */
export function buildAdWrngMessage(form) {
  const station = (form.stationIcao || DEFAULT_STATION).toUpperCase().trim();
  const seq = form.seqNo || 1;
  const validFrom = fromUtcInputValue(form.validFromUtc);
  const validTo = fromUtcInputValue(form.validToUtc);
  const issueDdHhMm = formatIcaoDdHhMm(validFrom);
  const validStr = `${issueDdHhMm}/${formatIcaoDdHhMm(validTo)}`;
  const headingPrefix = String(form.wmoHeading ?? 'WOID42').toUpperCase().trim();
  const headingLine = headingPrefix ? `${headingPrefix} ${station} ${issueDdHhMm}\n` : '';

  if (form.actionType === 'CANCEL') {
    const cnlSeq = form.cancelledSeqNo || 1;
    const cnlValid = form.cancelledValidText || validStr;
    return `${headingLine}${station} AD WRNG ${seq} VALID ${validStr} CNL AD WRNG ${cnlSeq} ${cnlValid}=`;
  }

  const parts = [`${station} AD WRNG ${seq} VALID ${validStr}`];

  // Phenomena
  const phens = Array.isArray(form.adPhenomena) ? form.adPhenomena : [];
  const phenTokens = [];
  phens.forEach((code) => {
    if (code === 'SFC_WIND') {
      const dir = String(form.windDir || '').trim();
      const spd = String(form.windSpd || '').trim();
      const gust = String(form.windGust || '').trim();
      if (dir && spd) {
        phenTokens.push(`SFC WIND ${dir.padStart(3, '0')}/${spd}KT${gust ? ` MAX ${gust}` : ''}`);
      } else if (spd) {
        phenTokens.push(`SFC WSPD ${spd}KT${gust ? ` MAX ${gust}` : ''}`);
      } else {
        phenTokens.push('SFC WSPD');
      }
    } else {
      phenTokens.push(code);
    }
  });

  if (phenTokens.length > 0) {
    parts.push(phenTokens.join(' '));
  }

  // Basis: OBS / FCST
  if (form.basis === 'OBS') {
    const obsTime = form.obsTimeHhMm ? `${form.obsTimeHhMm.replace(':', '')}Z` : formatIcaoHhMmZ(validFrom);
    parts.push(`OBS AT ${obsTime}`);
  } else if (form.basis === 'OBS_FCST') {
    const obsTime = form.obsTimeHhMm ? `${form.obsTimeHhMm.replace(':', '')}Z` : formatIcaoHhMmZ(validFrom);
    parts.push(`OBS AT ${obsTime} AND FCST`);
  } else {
    parts.push('FCST');
  }

  // Intensity change
  if (form.intensityChange) {
    parts.push(form.intensityChange);
  }

  // Optional remarks
  if (form.remarks && form.remarks.trim()) {
    parts.push(form.remarks.trim().toUpperCase());
  }

  return `${headingLine}${parts.join(' ')}=`;
}

/** Build ICAO Annex 3 Wind Shear Warning (WS WRNG) message with WMO Heading */
export function buildWsWrngMessage(form) {
  const station = (form.stationIcao || DEFAULT_STATION).toUpperCase().trim();
  const seq = form.seqNo || 1;
  const validFrom = fromUtcInputValue(form.validFromUtc);
  const validTo = fromUtcInputValue(form.validToUtc);
  const issueStr = formatIcaoDdHhMm(validFrom);
  const validToStr = formatIcaoDdHhMm(validTo);
  const headingPrefix = String(form.wmoHeading ?? 'WOID42').toUpperCase().trim();
  const headingLine = headingPrefix ? `${headingPrefix} ${station} ${issueStr}\n` : '';
  const validClause = form.wsValidityMode === 'RANGE'
    ? `VALID ${issueStr}/${validToStr}`
    : `${issueStr} VALID TL ${validToStr}`;

  if (form.actionType === 'CANCEL') {
    const cnlSeq = form.cancelledSeqNo || 1;
    const cnlValid = form.cancelledValidText || `${issueStr}/${validToStr}`;
    return `${headingLine}${station} WS WRNG ${seq} ${validClause} CNL WS WRNG ${cnlSeq} ${cnlValid}=`;
  }

  const parts = [`${station} WS WRNG ${seq} ${validClause}`];

  // Phenomenon (WS or MBST)
  parts.push(form.wsPhenomenon || 'WS');

  // Location: phase + runway + altitude
  if (form.wsPhase) parts.push(form.wsPhase);
  if (form.wsRunway) parts.push(form.wsRunway);
  if (form.wsAltitude) parts.push(form.wsAltitude);

  // Source: OBS / REP / FCST
  const obsTime = form.obsTimeHhMm ? `${form.obsTimeHhMm.replace(':', '')}Z` : formatIcaoHhMmZ(validFrom);
  if (form.wsSource === 'REP') {
    const ac = form.aircraftType ? ` ${form.aircraftType.toUpperCase().trim()}` : '';
    parts.push(`REP AT ${obsTime}${ac}`);
  } else if (form.wsSource === 'OBS') {
    parts.push(`OBS AT ${obsTime}`);
  } else {
    parts.push('FCST');
  }

  // Wind comparison details
  if (form.wsSfcWind && form.wsSfcWind.trim()) {
    parts.push(`SFC WIND: ${form.wsSfcWind.trim().toUpperCase()}`);
  }
  if (form.wsUpperWind && form.wsUpperWind.trim()) {
    const altLabel = form.wsUpperAlt ? form.wsUpperAlt.trim().toUpperCase() : '1000FT';
    parts.push(`WIND AT ${altLabel}: ${form.wsUpperWind.trim().toUpperCase()}`);
  }

  // Airspeed impact
  if (form.wsAirspeedEffect && form.wsAirspeedKt) {
    parts.push(`${form.wsAirspeedEffect} OF AIRSPEED ${form.wsAirspeedKt}KT`);
  }

  if (form.remarks && form.remarks.trim()) {
    parts.push(form.remarks.trim().toUpperCase());
  }

  return `${headingLine}${parts.join(' ')}=`;
}

/** Validate warning form before saving */
export function validateWarningForm(form) {
  const errors = [];
  const warnings = [];

  const fromDt = fromUtcInputValue(form.validFromUtc);
  const toDt = fromUtcInputValue(form.validToUtc);

  if (!fromDt || !toDt) {
    errors.push('Waktu mulai dan berakhir (UTC) wajib diisi.');
  } else {
    const diffHours = (toDt.getTime() - fromDt.getTime()) / (1000 * 60 * 60);
    if (diffHours <= 0) {
      errors.push('Waktu berakhir (Valid To) harus lebih besar dari waktu mulai (Valid From).');
    }
    if (form.warningType === 'AD_WRNG' && form.actionType === 'ISSUE' && diffHours > 4) {
      warnings.push('Sesuai ICAO Annex 3, masa berlaku Aerodrome Warning umumnya maksimal 4 jam.');
    }
  }

  if (form.actionType === 'ISSUE') {
    if (form.warningType === 'AD_WRNG') {
      if (!form.adPhenomena || form.adPhenomena.length === 0) {
        errors.push('Pilih minimal 1 fenomena cuaca untuk Aerodrome Warning.');
      }
      if (form.adPhenomena?.includes('SFC_WIND') && !form.windSpd) {
        errors.push('Masukkan kecepatan angin permukaan (KT) untuk fenomena SFC WIND.');
      }
    } else {
      if (!form.wsRunway && !form.wsPhase) {
        errors.push('Pilih lokasi/runway atau fase penerbangan untuk Wind Shear Warning.');
      }
    }
  }

  if (!form.forecaster) {
    errors.push('Pilih Forecaster On Duty terlebih dahulu.');
  }

  return { valid: errors.length === 0, errors, warnings };
}

/** Generate Indonesian narrative text from AD WRNG or WS WRNG form */
export function buildWarningNarrative(form) {
  if (form.actionType === 'CANCEL') {
    const typeLabel = form.warningType === 'WS_WRNG' ? 'Wind Shear Warning' : 'Aerodrome Warning';
    return `Pembatalan ${typeLabel} Nomor ${form.cancelledSeqNo || 1} (${form.cancelledValidText || '-'}). Kondisi cuaca berbahaya telah berakhir.`;
  }

  if (form.warningType === 'WS_WRNG') {
    const typeText = form.wsPhenomenon === 'MBST' ? 'Microburst' : 'Wind Shear';
    const locParts = [form.wsPhase, form.wsRunway, form.wsAltitude].filter(Boolean).join(' ');
    const srcText =
      form.wsSource === 'REP'
        ? `berdasarkan laporan pesawat ${form.aircraftType || ''}`.trim()
        : form.wsSource === 'OBS'
          ? 'berdasarkan pengamatan'
          : 'berdasarkan prakiraan';
    const windDetail = [
      form.wsSfcWind ? `angin permukaan ${form.wsSfcWind}` : '',
      form.wsUpperWind ? `angin pada ${form.wsUpperAlt || '1000FT'} ${form.wsUpperWind}` : '',
    ]
      .filter(Boolean)
      .join(', ');
    const airspeed =
      form.wsAirspeedEffect && form.wsAirspeedKt
        ? ` dengan potensi ${form.wsAirspeedEffect === 'LOSS' ? 'penurunan' : 'penambahan'} airspeed ${form.wsAirspeedKt} knot`
        : '';

    return `Terjadi ${typeText} pada sektor ${locParts || 'bandara'} ${srcText}${windDetail ? ` (${windDetail})` : ''}${airspeed}.`;
  }

  // AD_WRNG narrative
  const phenMap = {
    TS: 'badai guntur (Thunderstorm)',
    SQ: 'angin kencang mendadak (Squall)',
    GR: 'hujan es (Hail)',
    'HVY RA': 'hujan lebat',
    VA: 'abu vulkanik',
    'VA DEPO': 'endapan abu vulkanik',
    DS: 'badai debu',
    SS: 'badai pasir',
    TC: 'siklon tropis',
    TSUNAMI: 'tsunami',
    'TOX CHEM': 'bahan kimia beracun',
  };

  const phrases = [];
  (form.adPhenomena || []).forEach((code) => {
    if (code === 'SFC_WIND') {
      const spd = form.windSpd ? `${form.windSpd} knot` : '';
      const gust = form.windGust ? ` maksimum ${form.windGust} knot` : '';
      const dir = form.windDir ? ` dari arah ${form.windDir}°` : '';
      phrases.push(`angin kencang${dir} dengan kecepatan ${spd}${gust}`.trim());
    } else if (phenMap[code]) {
      phrases.push(phenMap[code]);
    }
  });

  if (phrases.length === 0) return '';
  const joined = phrases.length === 1
    ? phrases[0]
    : `${phrases.slice(0, -1).join(', ')} dan ${phrases[phrases.length - 1]}`;
  return `Terjadi ${joined}.`;
}

/** Generate Remark/Trend text in Indonesian */
export function buildRemarkTrend(form) {
  if (form.actionType === 'CANCEL') {
    return 'Peringatan sebelumnya resmi dibatalkan.';
  }
  const fromDt = fromUtcInputValue(form.validFromUtc);
  const toDt = fromUtcInputValue(form.validToUtc);
  let durText = 'Selama masa berlaku';
  if (fromDt && toDt && toDt > fromDt) {
    const mins = Math.round((toDt.getTime() - fromDt.getTime()) / 60000);
    if (mins >= 60 && mins % 60 === 0) {
      durText = `${mins / 60} jam ke depan`;
    } else {
      durText = `${mins} menit ke depan`;
    }
  }
  const trendMap = {
    NC: 'tidak mengalami perubahan',
    INTSF: 'berpotensi menguat / meningkat',
    WKN: 'berpotensi melemah / berkurang',
  };
  const trendStr = trendMap[form.intensityChange] || 'tidak mengalami perubahan';
  const extra = form.remarks?.trim() ? ` (${form.remarks.trim()})` : '';
  return `${durText} ${trendStr}${extra}.`;
}
