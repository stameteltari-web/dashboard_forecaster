/**
 * Helper format Prospek Cuaca Mingguan.
 * parsePgOrJsonArray, cleanNarrativeLine, formatPantauanFromData, formatPeriodWeatherCell
 * dipindahkan apa adanya dari routes/pdf.js (dipakai PDF/preview Mingguan) agar olahan
 * infografis memakai logika teks yang sama. describeIslandPeriod khusus infografis.
 */

const { flattenNarrative, flattenFields } = require('./security');

function parsePgOrJsonArray(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.map(v => String(v || '').trim()).filter(Boolean);
  const s = String(val).trim();
  if (!s) return [];
  // JSON array
  if (s.startsWith('[') && s.endsWith(']')) {
    try {
      const arr = JSON.parse(s);
      if (Array.isArray(arr)) return arr.map(v => String(v || '').trim()).filter(Boolean);
    } catch (_) {}
  }
  // PostgreSQL array literal {"item 1","item 2"}
  if (s.startsWith('{') && s.endsWith('}')) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    const items = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if (ch === '\\' && i + 1 < inner.length) {
        cur += inner[++i];
      } else if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        if (cur.trim()) items.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) items.push(cur.trim());
    return items;
  }
  return s.split(/\|\|\||\n/).map(v => v.trim()).filter(Boolean);
}

function cleanNarrativeLine(txt) {
  if (!txt) return '';
  return String(txt)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<(?!\/?(?:b|strong)(?=>|\s))[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/^[\u2022•\-]\s*/, '')
    .trim();
}

const PANTAUAN_TEXT_FIELDS = ['musim', 'regional', 'kelembaban', 'suhuLautText', 'tekananText', 'generalText'];

// Buang baris baru tersembunyi pada isian teks pantauan (termasuk data lama).
function flattenPantauan(d) {
  const next = flattenFields(d, PANTAUAN_TEXT_FIELDS);
  if (Array.isArray(next.sigWeather)) next.sigWeather = next.sigWeather.map(flattenNarrative);
  return next;
}

function formatPantauanFromData(data) {
  if (!data) return [];
  const d = flattenPantauan(data);
  const items = [];
  if (d.musim) items.push(cleanNarrativeLine(d.musim));
  if (d.regional) items.push(cleanNarrativeLine(d.regional));
  if (Array.isArray(d.sigWeather) && d.sigWeather.length > 0) {
    items.push(d.sigWeather.map(pt => cleanNarrativeLine(pt)).filter(Boolean).join('\n'));
  }
  if (d.kelembaban) items.push(cleanNarrativeLine(d.kelembaban));

  // D. Suhu Muka Laut — text mode vs parameter mode
  if (d.suhuLautMode === 'text') {
    if (d.suhuLautText) items.push(cleanNarrativeLine(d.suhuLautText));
  } else if (d.suhuLaut && (d.suhuLaut.min || d.suhuLaut.max)) {
    items.push(`Suhu muka laut di wilayah NTT umumnya berkisar antara ${d.suhuLaut.min}°C – ${d.suhuLaut.max}°C dengan anomali suhu muka laut di wilayah NTT berkisar antara ${d.suhuLaut.anomaliMin}°C hingga ${d.suhuLaut.anomaliMax}°C.`);
  }

  // E. Tekanan Udara — text mode vs parameter mode
  if (d.tekananMode === 'text') {
    if (d.tekananText) items.push(cleanNarrativeLine(d.tekananText));
  } else if (d.tekanan && (d.tekanan.indoMin || d.tekanan.indoMax)) {
    items.push(`Tekanan udara di wilayah Indonesia pada umumnya berkisar antara ${d.tekanan.indoMin} – ${d.tekanan.indoMax} hPa. Tekanan udara di wilayah Asia berkisar antara ${d.tekanan.asiaMin} – ${d.tekanan.asiaMax} hPa, sedangkan di wilayah Australia berkisar antara ${d.tekanan.ausMin} hPa – ${d.tekanan.ausMax} hPa.`);
  }

  // F. General Condition — text mode vs parameter mode
  if (d.generalMode === 'text') {
    if (d.generalText) items.push(cleanNarrativeLine(d.generalText));
  } else if (d.general) {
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
      const lokasi = d.general.lokasi || 'seluruh wilayah NTT';
      if (pRange) genPotensi = ` dan ada potensi ${pRange} di ${lokasi}${ekstra}`;
    }
    items.push(`Kondisi cuaca secara umum ${genCuaca}${genPotensi}. Suhu udara berkisar dari ${d.general.suhuMin} – ${d.general.suhuMax}°C, kelembaban udara berkisar antara ${d.general.lembapMin} – ${d.general.lembapMax}%.`);
  }
  return items.filter(Boolean);
}

function formatPeriodWeatherCell(p) {
  if (!p || Object.keys(p).length === 0) return null;
  const cuaca = (p.genA && p.genA !== '-')
    ? (p.genB && p.genB !== '-' ? `${p.genA} – ${p.genB}` : p.genA)
    : '-';
  let hujanText = '';
  if (p.rainOn) {
    const stripHujan = (s) => String(s || '').replace(/^Hujan\s+/i, '').trim();
    const rA = (p.rainA && p.rainA !== '-') ? stripHujan(p.rainA) : '';
    const rB = (p.rainB && p.rainB !== '-') ? stripHujan(p.rainB) : '';
    const hujanRange = rA ? (rB && rB !== rA ? `${rA} – ${rB}` : rA) : '';
    const ex = [];
    if (p.petir) ex.push('Petir');
    if (p.angin) ex.push('Angin Kencang');
    const ekstra = ex.length > 0 ? ` disertai ${ex.join(' dan ')}` : '';
    if (hujanRange) hujanText = `\nBerpotensi Hujan ${hujanRange}${ekstra}.`;
  }
  return `Umumnya ${cuaca}.${hujanText}`;
}

const RAIN_LEVELS = { 'hujan ringan': 1, 'hujan sedang': 2, 'hujan lebat': 3, 'hujan sangat lebat': 4 };
const RAIN_LABELS = ['', 'Ringan', 'Sedang', 'Lebat', 'Sangat Lebat'];

function isSet(v) {
  return v !== undefined && v !== null && String(v).trim() !== '' && v !== '-';
}

function rangeText(a, b, sep = ' – ') {
  if (!isSet(a)) return '';
  return isSet(b) && b !== a ? `${a}${sep}${b}` : String(a);
}

function iconForWeather(names, rainLevel, petir) {
  const all = names.filter(isSet).map((n) => String(n).toLowerCase());
  if (all.some((n) => n.includes('petir')) || (rainLevel > 0 && petir)) return 'hujan-petir';
  if (rainLevel > 0 || all.some((n) => n.includes('hujan'))) return 'hujan';
  if (all.some((n) => n.includes('kabut') || n.includes('kabur'))) return 'kabut';
  if (all.some((n) => n === 'berawan' || n === 'berawan tebal')) return 'berawan';
  if (all.some((n) => n === 'cerah berawan')) return 'cerah-berawan';
  if (all.some((n) => n === 'cerah')) return 'cerah';
  return 'berawan';
}

/**
 * Olah satu pulau × satu periode dari weatherData mentah
 * ({ genA, genB, rainOn, rainA, rainB, petir, angin }).
 * fallbackText dipakai untuk data lama tanpa weatherData (kolom teks timor_p1, dst.).
 */
function describeIslandPeriod(p, fallbackText = '') {
  const hasRaw = p && typeof p === 'object' && Object.keys(p).length > 0;
  if (!hasRaw) {
    const txt = cleanNarrativeLine(fallbackText).replace(/<[^>]+>/g, '').replace(/\s+-\s+/g, ' – ').trim();
    const lower = txt.toLowerCase();
    let lvl = 0;
    Object.entries(RAIN_LEVELS).forEach(([k, v]) => { if (lower.includes(k)) lvl = Math.max(lvl, v); });
    const petir = lower.includes('petir');
    return {
      has_data: Boolean(txt),
      cuaca: txt || '-',
      umumnya: txt ? `Umumnya ${txt.replace(/\.$/, '')}.` : 'Tidak ada data.',
      berpotensi: lvl > 0,
      potensi: lvl > 0 ? 'Berpotensi Hujan' : 'Tidak Berpotensi Hujan',
      rain_level: lvl,
      rain_label: RAIN_LABELS[lvl],
      petir,
      angin: lower.includes('angin'),
      icon: iconForWeather([txt], lvl, petir),
    };
  }

  const cuaca = rangeText(p.genA, p.genB) || '-';
  const strip = (s) => String(s || '').replace(/^Hujan\s+/i, '').trim();
  const lvlA = isSet(p.rainA) ? (RAIN_LEVELS[String(p.rainA).toLowerCase()] || 1) : 0;
  const lvlB = isSet(p.rainB) ? (RAIN_LEVELS[String(p.rainB).toLowerCase()] || 1) : 0;
  const rainLevel = p.rainOn ? Math.max(lvlA, lvlB, isSet(p.rainA) ? 1 : 0) : 0;
  const petir = Boolean(p.rainOn && p.petir);
  const angin = Boolean(p.rainOn && p.angin);

  let potensi = 'Tidak Berpotensi Hujan';
  if (rainLevel > 0) {
    const ex = [];
    if (petir) ex.push('Petir');
    if (angin) ex.push('Angin Kencang');
    const hujan = rangeText(strip(p.rainA), isSet(p.rainB) ? strip(p.rainB) : '');
    potensi = `Berpotensi Hujan ${hujan}${ex.length ? ` disertai ${ex.join(' dan ')}` : ''}`;
  }

  return {
    has_data: cuaca !== '-',
    cuaca,
    umumnya: `Umumnya ${cuaca}.`,
    berpotensi: rainLevel > 0,
    potensi,
    rain_level: rainLevel,
    rain_label: RAIN_LABELS[rainLevel],
    petir,
    angin,
    icon: iconForWeather([p.genA, p.genB], rainLevel, petir),
  };
}

module.exports = {
  parsePgOrJsonArray,
  cleanNarrativeLine,
  formatPantauanFromData,
  flattenPantauan,
  formatPeriodWeatherCell,
  describeIslandPeriod,
};
