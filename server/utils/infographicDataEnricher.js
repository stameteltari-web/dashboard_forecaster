/**
 * Enriches raw form data with computed/derived variables (date ranges,
 * kab/kota counts per level/day, parsed lists) and image assets before
 * passing into EJS templates.
 */

const BULAN_INDO = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

function parseDateSafe(tglId) {
  if (!tglId || typeof tglId !== 'string') return null;
  const match = tglId.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function addDays(date, days) {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

function toIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatIndoDate(date) {
  return `${date.getDate()} ${BULAN_INDO[date.getMonth()]} ${date.getFullYear()}`;
}

function formatIndoRange(startDate, endDate, uppercaseMonth = true) {
  const m1 = BULAN_INDO[startDate.getMonth()];
  const m2 = BULAN_INDO[endDate.getMonth()];
  const formatM = (m) => (uppercaseMonth ? m.toUpperCase() : m);

  if (startDate.getFullYear() === endDate.getFullYear()) {
    if (startDate.getMonth() === endDate.getMonth()) {
      return `${startDate.getDate()} - ${endDate.getDate()} ${formatM(m1)} ${startDate.getFullYear()}`;
    }
    return `${startDate.getDate()} ${formatM(m1)} - ${endDate.getDate()} ${formatM(m2)} ${startDate.getFullYear()}`;
  }
  return `${startDate.getDate()} ${formatM(m1)} ${startDate.getFullYear()} - ${endDate.getDate()} ${formatM(m2)} ${endDate.getFullYear()}`;
}

function splitRegions(value) {
  if (!value || typeof value !== 'string') return [];
  const trimmed = value.trim();
  if (!trimmed || trimmed === '-') return [];
  return trimmed
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item && item !== '-');
}

function splitNarrativePoints(value) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.map((v) => String(v).replace(/<[^>]*>?/gm, '').trim()).filter(Boolean);
  }
  if (typeof value !== 'string') return [];
  return value
    .split('|||')
    .map((p) => p.replace(/<[^>]*>?/gm, '').trim())
    .filter(Boolean);
}

function computeHarian(data) {
  const baseDate = parseDateSafe(data.tgl_id) || new Date();
  const d1 = baseDate;
  const d2 = addDays(baseDate, 1);
  const d3 = addDays(baseDate, 2);

  const buildDayStats = (prefix) => {
    const waspadaList = splitRegions(data[`${prefix}_waspada`]);
    const siagaList = splitRegions(data[`${prefix}_siaga`]);
    const awasList = splitRegions(data[`${prefix}_awas`]);
    const anginList = splitRegions(data[`${prefix}_angin`]);
    return {
      waspada_list: waspadaList,
      siaga_list: siagaList,
      awas_list: awasList,
      angin_list: anginList,
      waspada_count: waspadaList.length,
      siaga_count: siagaList.length,
      awas_count: awasList.length,
      angin_count: anginList.length,
      total_count: waspadaList.length + siagaList.length + awasList.length + anginList.length,
    };
  };

  const day1 = buildDayStats('day1');
  const day2 = buildDayStats('day2');
  const day3 = buildDayStats('day3');

  return {
    periode_label: formatIndoRange(d1, d3, true),
    hari_1_tgl: toIsoDate(d1),
    hari_2_tgl: toIsoDate(d2),
    hari_3_tgl: toIsoDate(d3),
    hari_1_label: formatIndoDate(d1),
    hari_2_label: formatIndoDate(d2),
    hari_3_label: formatIndoDate(d3),
    dinamika_list: splitNarrativePoints(data.dinamika_atmosfer),
    himbauan_list: splitNarrativePoints(data.himbauan),
    stats: {
      day1,
      day2,
      day3,
      total_waspada: day1.waspada_count + day2.waspada_count + day3.waspada_count,
      total_siaga: day1.siaga_count + day2.siaga_count + day3.siaga_count,
      total_awas: day1.awas_count + day2.awas_count + day3.awas_count,
      total_angin: day1.angin_count + day2.angin_count + day3.angin_count,
      total_all: day1.total_count + day2.total_count + day3.total_count,
    },
  };
}

function computeMingguan(data) {
  const baseDate = parseDateSafe(data.tgl_id) || new Date();
  const endDate = addDays(baseDate, 6);

  return {
    periode_label: formatIndoRange(baseDate, endDate, true),
    tgl_mulai_label: formatIndoDate(baseDate),
    tgl_akhir_label: formatIndoDate(endDate),
    pantauan_list: splitNarrativePoints(data.pantauan),
    peringatan_list: splitNarrativePoints(data.peringatan),
  };
}

function computeBandara(data) {
  const baseDate = parseDateSafe(data.tgl_id) || new Date();
  const periods = Array.isArray(data?.raw_json?.periods) ? data.raw_json.periods : [];

  return {
    tgl_label: formatIndoDate(baseDate),
    periods,
    periods_count: periods.length,
    peringatan_list: splitNarrativePoints(data.peringatan),
  };
}

function computeNowcasting(data) {
  const peringatan = Array.isArray(data.peringatan_json) ? data.peringatan_json : [];
  const meluas = Array.isArray(data.meluas_json) ? data.meluas_json : [];
  return {
    tgl_label: formatTanggalIndo(data.tgl_id),
    mode_label: data.product_mode === 'UPDATE' ? 'UPDATE Peringatan Dini Cuaca' : 'Peringatan Dini Cuaca',
    waktu_berlaku: `${data.jam_berlaku || '00:00'} - ${data.jam_berakhir || '03:00'} ${data.zona_waktu || 'WITA'}`,
    peringatan_count: peringatan.reduce((sum, g) => sum + (g.kecamatan?.length || 0), 0),
    meluas_count: meluas.reduce((sum, g) => sum + (g.kecamatan?.length || 0), 0),
  };
}

function enrichInfographicData(formId, rawData = {}) {
  const data = rawData && typeof rawData === 'object' ? rawData : {};

  if (formId === 'harian') {
    return computeHarian(data);
  }
  if (formId === 'mingguan') {
    return computeMingguan(data);
  }
  if (formId === 'bandara') {
    return computeBandara(data);
  }
  if (formId === 'nowcasting') {
    return computeNowcasting(data);
  }
  return {};
}

module.exports = {
  enrichInfographicData,
};
