/** Kode Sinoptik BMKGSatu: pilihan untuk editor template, rincian tooltip, dan ubah-bentuk data template ↔ isian editor. */

export const GENUS = ['Ci', 'Cc', 'Cs', 'Ac', 'As', 'Ns', 'Sc', 'St', 'Cu', 'Cb'];
export const filled = (v) => v !== null && v !== undefined && v !== '';

const UNSEEN = 'tidak terlihat';
/**
 * types = jenis yang diizinkan formulir untuk tiap kode (dicek 2026-12-31). layers = jumlah lapisan di formulir.
 * Puncak, elevasi, dan arah sebenarnya hanya ada untuk CL 2, 3, 8, 9 pada dua lapisan pertama.
 */
export const LEVELS = [
  {
    part: 'rendah', code: 'CL', label: 'Awan rendah', layers: 3, peak: '2389',
    names: ['tidak ada awan', 'Cu humilis atau fractus', 'Cu mediocris atau congestus', 'Cb tanpa landasan (calvus)', 'Sc dari Cu yang melebar', 'Sc bukan dari Cu', 'St nebulosus atau fractus', 'St/Cu fractus cuaca buruk', 'Cu dan Sc beda tinggi dasar', 'Cb berlandasan (capillatus)'],
    types: { 1: '8', 2: '86', 3: '9867', 4: '6', 5: '6', 6: '7', 7: '78', 8: '86', 9: '9867' },
  },
  {
    part: 'menengah', code: 'CM', label: 'Awan menengah', layers: 2, peak: '',
    names: ['tidak ada awan', 'As translucidus', 'As opacus atau Ns', 'Ac translucidus satu lapis', 'Ac lenticularis, berubah-ubah', 'Ac berpita, menyebar di langit', 'Ac dari Cu atau Cb', 'Ac berlapis atau opacus', 'Ac castellanus atau floccus', 'Ac langit kacau'],
    types: { 1: '4', 2: '45', 3: '3', 4: '3', 5: '3', 6: '3', 7: '345', 8: '3', 9: '34' },
  },
  {
    part: 'tinggi', code: 'CH', label: 'Awan tinggi', layers: 2, peak: '',
    names: ['tidak ada awan', 'Ci fibratus, tidak menyebar', 'Ci spissatus, tidak menyebar', 'Ci spissatus dari Cb', 'Ci menyebar di langit', 'Ci/Cs menyebar, di bawah 45°', 'Ci/Cs menyebar, di atas 45°', 'Cs menutupi seluruh langit', 'Cs sebagian langit, tidak menyebar', 'Cc sendiri atau dominan'],
    types: { 1: '0', 2: '0', 3: '0', 4: '0', 5: '02', 6: '02', 7: '012', 8: '012', 9: '012' },
  },
];
const codeName = (level, value) => (value === '/' ? UNSEEN : level.names[value] || '');
export const codeOptions = (level) => [...level.names.map((n, i) => [String(i), `${i} - ${n}`]), ['/', `/ - ${UNSEEN}`]];

const numbered = (names) => names.map((n, i) => [String(i), `${i} - ${n}`]);
export const ARAH = numbered(['diam', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'segala arah']);
export const SUDUT = numbered(['puncak tidak terlihat', '45° atau lebih', '±30°', '±20°', '±15°', '±12°', '±9°', '±7°', '±6°', 'kurang dari 5°']);
export const TANAH = numbered(['kering', 'lembab', 'basah', 'tergenang']);
export const PAST_WEATHER = [...numbered(['awan setengah langit atau kurang', 'awan berubah-ubah', 'awan lebih dari setengah langit', 'badai pasir/debu', 'kabut atau kekaburan tebal', 'gerimis', 'hujan', 'salju', 'shower', 'badai guntur']), ['/', '/ - tidak diketahui']];
export const OKTAS = Array.from({ length: 8 }, (_, i) => [String(i + 1), `${i + 1}/8`]);
export const SKY = [['0', '0 - tanpa awan'], ...OKTAS, ['9', '9 - langit terhalang kabut'], ['/', '/ - tidak dapat ditentukan']];
/** N ini membuat formulir mengisi dan mengunci semua awan sendiri. */
export const skyLocksClouds = (n) => ['0', '9', '/'].includes(n);

const nameIn = (options, value) => options.find(([v]) => v === String(value))?.[1].replace(/^. - /, '') || String(value);
const okta = (v) => (/^[0-8]$/.test(v) ? `${v}/8` : String(v));

function layerLine(part, i) {
  return [
    GENUS[part.jenis[i]] || part.jenis[i],
    filled(part.jumlah?.[i]) && okta(part.jumlah[i]),
    filled(part.tinggi_dasar?.[i]) && `dasar ${part.tinggi_dasar[i]} m`,
    filled(part.tinggi_puncak?.[i]) && `puncak ${part.tinggi_puncak[i]} m`,
    filled(part.arah?.[i]) && `arah gerak ${nameIn(ARAH, part.arah[i])}`,
    filled(part.sudut?.[i]) && `elevasi ${nameIn(SUDUT, part.sudut[i])}`,
    filled(part.da?.[i]) && `arah sebenarnya ${nameIn(ARAH, part.da[i])}`,
  ].filter(Boolean).join(', ');
}

/** Rincian untuk tooltip: [{ title, lines[] }]. */
export function describe(data) {
  const out = [];
  const add = (title, lines) => { const l = lines.filter(Boolean); if (l.length) out.push({ title, lines: l }); };
  const c = data.cuaca || {};
  add('Cuaca', [
    filled(c.present_weather_ww) && `ww ${String(c.present_weather_ww).padStart(2, '0')}`,
    filled(c.past_weather_w1) && `W1 ${c.past_weather_w1}: ${nameIn(PAST_WEATHER, c.past_weather_w1)}`,
    filled(c.past_weather_w2) && `W2 ${c.past_weather_w2}: ${nameIn(PAST_WEATHER, c.past_weather_w2)}`,
  ]);
  const n = data.langit?.cloud_cover_oktas_m;
  add('Tutupan langit', [filled(n) && (skyLocksClouds(n) ? `N ${n}: ${nameIn(SKY, n)}` : `N ${okta(n)}`)]);
  LEVELS.forEach((level) => {
    const part = data[level.part];
    const code = part?.[level.code];
    if (!filled(code)) return;
    const auto = code === '0' || code === '/';
    const layers = auto ? [] : [0, 1, 2].filter((i) => filled(part.jenis?.[i]));
    const total = part[`N${level.code}`];
    const incomplete = layers.some((i) => !filled(part.jumlah?.[i]) || !filled(part.tinggi_dasar?.[i]) || !filled(part.arah?.[i]));
    add(level.label, [
      `${level.code} ${code}: ${codeName(level, code)}`,
      !auto && filled(total) && `N${level.code} ${okta(total)}`,
      ...layers.map((i) => (layers.length > 1 ? `Lapisan ${i + 1}: ` : '') + layerLine(part, i)),
      incomplete && 'Jumlah, dasar, atau arah yang kosong diisi petugas',
    ]);
  });
  add('Keadaan tanah', [filled(data.tanah?.land_cond) && `${data.tanah.land_cond}: ${nameIn(TANAH, data.tanah.land_cond)}`]);
  return out;
}

// ── Isian editor ─────────────────────────────────────────────────────────────
const text = (v) => (filled(v) ? String(v) : '');
const value = (v) => (/^\d+$/.test(v) ? Number(v) : v || null);
export const emptyLayer = () => ({ jenis: '', jumlah: '', dasar: '', arah: '', puncak: '', sudut: '', da: '' });

export function toForm(data) {
  const c = data.cuaca || {};
  const form = {
    cuaca: { on: [c.present_weather_ww, c.past_weather_w1, c.past_weather_w2].some(filled), ww: text(c.present_weather_ww), w1: text(c.past_weather_w1), w2: text(c.past_weather_w2) },
    langit: { on: filled(data.langit?.cloud_cover_oktas_m), n: text(data.langit?.cloud_cover_oktas_m) },
    tanah: { on: filled(data.tanah?.land_cond), kode: text(data.tanah?.land_cond) },
  };
  LEVELS.forEach(({ part, code, layers }) => {
    const p = data[part] || {};
    const used = Array.from({ length: layers }, (_, i) => i).filter((i) => /^\d$/.test(p.jenis?.[i] ?? ''));
    form[part] = {
      on: filled(p[code]), code: text(p[code]), total: text(p[`N${code}`]),
      layers: used.length ? used.map((i) => ({
        jenis: text(p.jenis?.[i]), jumlah: text(p.jumlah?.[i]), dasar: text(p.tinggi_dasar?.[i]), arah: text(p.arah?.[i]),
        puncak: text(p.tinggi_puncak?.[i]), sudut: text(p.sudut?.[i]), da: text(p.da?.[i]),
      })) : [emptyLayer()],
    };
  });
  return form;
}

function cloudData({ part, code, layers, peak }, f) {
  // Kode 0 dan / : nilai yang juga diisi formulir sendiri.
  const auto = { 0: { jenis: '', jumlah: '0', arah: 0 }, '/': { jenis: '/', jumlah: '/', arah: 9 } }[f.code];
  const rows = auto ? [] : f.layers;
  const hasPeak = part === 'rendah' && peak.includes(f.code);
  const slots = (count, pick) => Object.fromEntries(Array.from({ length: count }, (_, i) => [i, rows[i] ? pick(rows[i]) : '']));
  const data = {
    cloud_2: rows.length > 1, [code]: f.code, [`N${code}`]: auto ? f.code : f.total,
    jenis: slots(layers, (r) => r.jenis), jumlah: slots(layers, (r) => r.jumlah),
    tinggi_dasar: slots(layers, (r) => value(r.dasar)), arah: slots(layers, (r) => value(r.arah)),
  };
  if (auto) ['jenis', 'jumlah', 'arah'].forEach((k) => { data[k][0] = auto[k]; });
  if (part === 'rendah') {
    data.cloud_3 = rows.length > 2;
    data.tinggi_puncak = slots(2, (r) => (hasPeak ? value(r.puncak) : ''));
    data.sudut = slots(2, (r) => (hasPeak ? value(r.sudut) : ''));
    data.da = slots(2, (r) => (hasPeak ? value(r.da) : ''));
  }
  return data;
}

/** { data } bila isian lengkap, atau { error }. */
export function toData(form) {
  const data = {};
  const { cuaca, langit, tanah } = form;
  if (cuaca.on) {
    if (!cuaca.ww && !cuaca.w1 && !cuaca.w2) return { error: 'Cuaca: isi ww, W1, atau W2, atau hilangkan centangnya.' };
    if (cuaca.ww && !/^\d{1,2}$/.test(cuaca.ww)) return { error: 'Cuaca: ww harus 00 sampai 99.' };
    data.cuaca = { present_weather_ww: value(cuaca.ww), past_weather_w1: value(cuaca.w1), past_weather_w2: value(cuaca.w2) };
  }
  if (langit.on) {
    if (!langit.n) return { error: 'Tutupan langit: pilih N, atau hilangkan centangnya.' };
    data.langit = { cloud_cover_oktas_m: langit.n };
  }
  if (!(langit.on && skyLocksClouds(langit.n))) {
    for (const level of LEVELS) {
      const f = form[level.part];
      if (!f.on) continue;
      if (!f.code) return { error: `${level.label}: pilih ${level.code}, atau hilangkan centangnya.` };
      if (f.code !== '0' && f.code !== '/') {
        for (const [i, r] of f.layers.entries()) {
          const at = `${level.label}, lapisan ${i + 1}`;
          if (!r.jenis) return { error: `${at}: pilih jenis awan.` };
          if ([r.dasar, r.puncak].some((v) => v && !/^\d{1,5}$/.test(v))) return { error: `${at}: tinggi harus angka dalam meter.` };
          if (level.peak.includes(f.code) && i < 2 && r.dasar && r.puncak && Number(r.puncak) <= Number(r.dasar)) return { error: `${at}: puncak harus lebih tinggi dari dasar.` };
        }
      }
      data[level.part] = cloudData(level, f);
    }
  }
  if (tanah.on) {
    if (!tanah.kode) return { error: 'Keadaan tanah: pilih kodenya, atau hilangkan centangnya.' };
    data.tanah = { land_cond: value(tanah.kode) };
  }
  return Object.keys(data).length ? { data } : { error: 'Centang minimal satu bagian.' };
}
