import { CUACA_CODES, cuacaText, joinIndo, buildRekomendasi } from './lewotobiNarrative';

/**
 * Pembaca teks Info Cuaca Lewotobi yang sudah jadi (dari Word/WhatsApp) → isian form.
 * Hanya membaca; form diisi oleh LewotobiPage setelah forecaster menekan Isi ke Form.
 */

/**
 * Desa per kecamatan di sekitar gunung, untuk mencocokkan nama desa di teks ke kecamatannya.
 * Sumber: kode wilayah Kemendagri (wilayah.id, diakses 2026-12-25). Padang Pasir = desa persiapan di Wulanggitang (BPBD Flores Timur).
 */
const DESA = {
  Wulanggitang: ['Ojandetun', 'Hewa', 'Waiula', 'Nawakote', 'Boru', 'Pululera', 'Nileknoheng', 'Hokeng Jaya', 'Pantai Oa', 'Boru Kedang', 'Klatanlo', 'Padang Pasir'],
  'Ile Bura': ['Riangbaring', 'Lewotobi', 'Nurabelen', 'Nobo', 'Lewoawang', 'Dulipali', 'Riang Rita'],
  Titehena: ['Kobasoma', 'Lewolaga', 'Lewoingu', 'Tuakepa', 'Tenawahang', 'Leraboleng', 'Serinuho', 'Watowara', 'Konga', 'Ile Gerong', 'Adabang', 'Dun Tana Lewoingu', 'Duli Jaya', 'Bokang Wolomatang'],
  'Demon Pagong': ['Lamika', 'Watotika Ile', 'Lewokluok', 'Blepanawa', 'Kawalelo', 'Bama', 'Lewo Muda'],
  Talibura: ['Darat Gunung', 'Ojang', 'Hikong', 'Nebe', 'Wailamung', 'Lewomada', 'Nangahale', 'Darat Pantai', 'Kringa', 'Bangkoor', 'Timutawa', "Udek Du'en", 'Watu Omok', 'Waipaar', 'Baokremot', 'Henga', 'Likonggete', 'Watubaing', 'Mamai'],
  Waiblama: ['Natarmage', 'Tanarawa', 'Pruda', 'Werang', 'Tua Bao', 'Ilinmedo', 'Watu Moning'],
};

const BULAN = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];
const LAWAN_ARAH = {
  Utara: 'Selatan', Selatan: 'Utara', Timur: 'Barat', Barat: 'Timur',
  'Timur Laut': 'Barat Daya', 'Barat Daya': 'Timur Laut', Tenggara: 'Barat Laut', 'Barat Laut': 'Tenggara',
};

export const placeKey = (s) => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
const uniq = (list) => [...new Set(list)];

function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    for (let j = 1; j <= b.length; j += 1) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}
const similar = (a, b) => {
  const x = placeKey(a);
  const y = placeKey(b);
  return 1 - distance(x, y) / Math.max(x.length, y.length, 1);
};

/** Buang format WhatsApp/Word tanpa mengubah kalimatnya. */
function clean(raw) {
  return String(raw || '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200B-\u200F\u2060\uFEFF]/g, '')
    .replace(/[*_~]/g, '')
    .replace(/[\u00A0\t ]+/g, ' ')
    .split('\n').map((l) => l.trim()).join('\n')
    .replace(/^["“”\s]+|["“”\s]+$/g, '');
}

/** Pisahkan teks menurut judul bagiannya. */
function splitSections(text) {
  const heads = [
    ['dampak', /(?:^|\n)\s*potensi dampak\b\s*:?|\bpotensi dampak\s*:/i],
    ['rekomendasi', /(?:^|\n)\s*rekomendasi\b\s*:?|\brekomendasi\s*:/i],
    ['keterangan', /(?:^|\n)\s*keterangan\b\s*:?|\bketerangan\s*:|\bketerangan\s+(?=waspada\s*:)/i],
  ].map(([id, re]) => ({ id, m: re.exec(text) })).filter((h) => h.m).sort((a, b) => a.m.index - b.m.index);
  const out = { narasi: text.slice(0, heads[0]?.m.index ?? text.length), dampak: '', rekomendasi: '' };
  heads.forEach((h, i) => {
    out[h.id] = text.slice(h.m.index + h.m[0].length, heads[i + 1]?.m.index ?? text.length);
  });
  out.narasi = out.narasi.replace(/\s*\n\s*/g, ' ').trim();
  out.dampak = out.dampak.replace(/\s*\n\s*/g, ' ').trim();
  return out;
}

function parseRekomendasi(text) {
  const body = text.trim();
  if (!body) return [];
  const numbered = /(?:^|\s)\d{1,2}[.)]\s*(?=[A-Z])/;
  let parts;
  if (numbered.test(body)) parts = body.split(new RegExp(numbered.source, 'g'));
  else if (/^[-•]/m.test(body)) parts = body.split(/(?:^|\n)[-•]\s*/);
  // Tanpa nomor: baris yang diawali huruf kecil adalah sambungan baris sebelumnya.
  else parts = body.replace(/\n+(?=[a-z(])/g, ' ').split('\n');
  return parts.map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
}

/** Pencocok nama tempat: kecamatan (daftar admin) dulu, lalu desa; beda ejaan 1–2 huruf bila kandidatnya tunggal. */
function makePlaceMatcher(groups, learned = {}) {
  const places = new Map();
  Object.entries(DESA).forEach(([kecamatan, list]) => list.forEach((name) => places.set(placeKey(name), { name, kecamatan, desa: true })));
  (groups || []).forEach((g) => (g.kecamatan || []).forEach((name) => places.set(placeKey(name), { name, kecamatan: name, desa: false })));
  return (raw) => {
    const key = placeKey(raw);
    if (!key) return null;
    if (places.has(key)) return places.get(key);
    if (learned[key]) return { name: raw, kecamatan: learned[key], desa: true, learned: true };
    if (key.length < 4) return null;
    const max = key.length <= 5 ? 1 : 2;
    const near = [...places.entries()].map(([k, p]) => ({ p, d: distance(key, k) })).sort((a, b) => a.d - b.d);
    if (near[0].d > max || near[1]?.d === near[0].d) return null;
    return { ...near[0].p, from: raw };
  };
}

/** Potongan "di wilayah: A, B dan C dan sekitarnya" → ['A', 'B', 'C']. */
function placeItems(segment) {
  const s = segment
    .replace(/\bkec\./gi, 'Kecamatan ').replace(/\bkab\./gi, 'Kabupaten ').replace(/\bds\./gi, 'Desa ')
    .replace(/(?:sekitar\s+)?(?:wilayah\s+)?(?:gunung|g\.)\s*lewotobi(?:\s+laki\s*-?\s*laki)?/gi, ' ')
    .replace(/\s+/g, ' ');
  const start = /\bdi\s*(?::|(?:sekitar\s+)?(?:wilayah|daerah|kawasan)\b\s*:?|(?=[A-Z]))/.exec(s) || /\bdi\s/i.exec(s);
  if (!start) return [];
  const rest = s.slice(start.index + start[0].length);
  const stop = /\b(?:dan\s+)?sekitarnya\b|\.(?:\s|$)|;|\s(?:pada|tanggal|mulai|pkl|pukul|hingga|sampai|yang|kondisi|diperkirakan|diprakirakan|berpotensi)\b/i.exec(rest);
  return rest.slice(0, stop ? stop.index : undefined)
    .split(/[,()/&]|\bdan\b|\bserta\b/i)
    .map((x) => x.replace(/\bkabupaten\b.*$/i, '').replace(/^[\s:–-]*(?:(?:kecamatan|desa|dusun|kampung|kelurahan|wilayah|di)\s+)*/i, '').trim())
    .filter((x) => placeKey(x).length > 1);
}

/** Semua tanggal & jam di narasi: yang pertama = mulai, yang kedua = berakhir. */
function parseWaktu(narasi, out) {
  const dates = [];
  const re = new RegExp(`\\b(\\d{1,2})(?:\\s+(${BULAN.join('|')})\\s+|[/-](\\d{1,2})[/-])(\\d{4})\\b`, 'gi');
  for (const m of narasi.matchAll(re)) {
    const bln = m[2] ? BULAN.indexOf(m[2].toLowerCase()) + 1 : Number(m[3]);
    const iso = `${m[4]}-${String(bln).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    const d = new Date(`${iso}T00:00:00Z`);
    if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso) out.warnings.push(`Tanggal "${m[0]}" tidak valid.`);
    else dates.push(iso);
  }
  const times = [...narasi.matchAll(/(?<![\d.,/])([01]?\d|2[0-3])[.:]([0-5]\d)(?![\d/]|\.\d)/g)].map((m) => `${m[1].padStart(2, '0')}.${m[2]}`);
  if (dates[0]) out.date = dates[0];
  if (times[0]) out.jamMulai = times[0];
  const wilayahWaktu = /\b(UTC|WIB|WIT)\b/.exec(narasi);
  if (wilayahWaktu && times.length) out.warnings.push(`Jam di teks memakai ${wilayahWaktu[1]}, sedangkan form memakai WITA. Periksa jamnya.`);

  const tertulis = Number(/\b(\d+)\s*(?:\([a-z ]+\)\s*)?jam\s*ke\s*-?\s*depan/i.exec(narasi)?.[1]) || null;
  let durasi = null;
  if (times.length > 1) {
    const min = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
    let diff = min(times[1]) - min(times[0]);
    if (dates.length > 1) diff += (new Date(dates[1]) - new Date(dates[0])) / 60000;
    else if (diff <= 0) diff += 1440;
    durasi = diff / 60;
    if (tertulis && tertulis !== durasi) out.warnings.push(`Teks menulis "${tertulis} jam ke depan", tetapi selisih jamnya ${+durasi.toFixed(1)} jam. Yang dipakai selisih jam.`);
  } else durasi = tertulis;
  if (durasi == null) return;
  if ([1, 2, 3].includes(durasi)) out.durasiJam = durasi;
  else out.warnings.push(`Masa berlaku di teks ${+durasi.toFixed(1)} jam, sedangkan form hanya 1, 2, atau 3 jam. Pilih durasinya di form.`);
}

function parseNormal(narasi, out, matcher, groups) {
  const m = /kondisi cuaca[^:]*:\s*([\s\S]*)/i.exec(narasi);
  const wilayah = m ? m[0].slice(0, m[0].length - m[1].length) : narasi;
  let rest = (m ? m[1] : narasi).toLowerCase();
  const found = [];
  [...CUACA_CODES].sort((a, b) => b.label.length - a.label.length).forEach((c) => {
    const re = new RegExp(`\\b${c.label.toLowerCase().replace(' ', '\\s+')}\\b`, 'g');
    if (re.test(rest)) { found.push(c.id); rest = rest.replace(re, ' '); }
  });
  const urut = CUACA_CODES.map((c) => c.id).filter((id) => found.includes(id));
  out.input.cuacaA = urut[0] || '';
  out.input.cuacaB = urut.length > 1 ? urut[urut.length - 1] : '';
  if (!urut.length) out.warnings.push('Kondisi cuaca tidak terbaca. Pilih di form.');
  else if (urut.length > 2) out.warnings.push(`Teks menyebut ${urut.length} kondisi cuaca; dipakai rentangnya: ${cuacaText(out.input.cuacaA, out.input.cuacaB)}.`);
  const lain = /hujan\s+(?:sedang|lebat|sangat lebat)|petir|kilat|kabut|asap/.exec(rest);
  if (lain) out.warnings.push(`"${lain[0]}" tidak ada di pilihan mode Normal dan tidak ikut diisi.`);

  // Nama kecamatan dicari di kalimat sebelum titik dua, yang terpanjang dulu (Adonara Barat sebelum Adonara).
  let scan = ` ${wilayah.replace(/(?:gunung|g\.)\s*lewotobi(?:\s+laki\s*-?\s*laki)?/gi, ' ')} `;
  const hits = [];
  groups.flatMap((g) => g.kecamatan || []).sort((a, b) => b.length - a.length).forEach((name) => {
    const re = new RegExp(`\\b${name.replace(/\s+/g, '\\s*')}\\b`, 'i');
    const hit = re.exec(scan);
    if (hit) { hits.push({ name, at: hit.index }); scan = scan.replace(re, (x) => '#'.repeat(x.length)); }
  });
  out.input.kecNormal = hits.sort((a, b) => a.at - b.at).map((h) => h.name);
  // Ejaan yang meleset: "Kecamatan Wulangitang".
  for (const k of scan.matchAll(/kec(?:amatan|\.)\s*([^,#:]+?)(?=\s+(?:dan|kec|kab)|[,:]|\s*$)/gi)) {
    const p = matcher(k[1]);
    if (p) { out.input.kecNormal.push(p.kecamatan); if (p.from) out.corrections.push({ from: p.from, to: p.name }); }
    else out.unknown.push(k[1].trim());
  }
  out.input.kecNormal = uniq(out.input.kecNormal);
}

function parsePd(sec, out, matcher, opts) {
  const { narasi } = sec;
  const intensitas = opts.intensitas || [];
  const resolve = (segment, bucket) => placeItems(segment).forEach((raw) => {
    const p = matcher(raw);
    if (!p) { bucket.names.push(raw); out.unknown.push(raw); return; }
    if (p.from && placeKey(p.from) !== placeKey(p.name)) out.corrections.push({ from: p.from, to: p.name });
    if (p.desa) bucket.names.push(p.name);
    bucket.kecamatan.push(p.kecamatan);
  });

  // Tiap frasa intensitas membuka potongan sendiri, sehingga teks dengan beberapa level ikut terbaca.
  const LV = 'sangat\\s+lebat|sedang|lebat|ekstrem|ekstrim';
  const marks = [...narasi.matchAll(new RegExp(`\\b(${LV})(?:\\s*(?:[-–—]|hingga|sampai|s/d)\\s*(${LV}))?\\b`, 'gi'))]
    .map((m) => {
      const a = m[1].toLowerCase().replace(/\s+/g, ' ');
      const b = (m[2] || '').toLowerCase().replace(/\s+/g, ' ');
      const id = /ekstr/.test(a + b) ? 'sangat-lebat-ekstrem' : /sangat/.test(a + b) ? 'lebat-sangat-lebat' : /lebat/.test(a + b) ? 'sedang-lebat' : (b || /hujan|intensitas/i.test(narasi.slice(Math.max(0, m.index - 25), m.index)) ? 'sedang-lebat' : '');
      return { at: m.index, single: !b, text: m[0], it: intensitas.find((x) => x.id === id) };
    }).filter((x) => x.it);
  const utama = { names: [], kecamatan: [] };
  const levels = {};
  const rank = (lv) => intensitas.findIndex((x) => x.level === lv);
  marks.forEach((mk, i) => {
    const bucket = { names: [], kecamatan: [] };
    resolve(narasi.slice(mk.at, marks[i + 1]?.at), bucket);
    utama.names.push(...bucket.names);
    bucket.kecamatan.forEach((k) => {
      utama.kecamatan.push(k);
      if (!levels[k] || rank(mk.it.level) > rank(levels[k])) levels[k] = mk.it.level;
    });
  });
  const rincian = /rincian lokasi\s*:\s*([^.]+)/i.exec(narasi);
  if (rincian) resolve(`di wilayah ${rincian[1]}`, utama);
  if (!marks.length) {
    out.warnings.push('Intensitas hujan tidak terbaca. Pilih di form.');
    resolve(narasi, utama);
  } else if (marks[0].single) {
    out.warnings.push(`Intensitas ditulis "${marks[0].text}" tanpa rentang; dibaca sebagai ${marks[0].it.label}. Periksa di form.`);
  }
  const kecPd = uniq(utama.kecamatan);
  const dipakai = uniq(kecPd.map((k) => levels[k]).filter(Boolean));
  const tertinggi = [...intensitas].reverse().find((x) => (dipakai.length ? dipakai.includes(x.level) : marks.some((mk) => mk.it === x)));
  const names = uniq(utama.names);

  const arahNama = [...(opts.arah || [])].sort((a, b) => b.length - a.length).join('|');
  const dari = new RegExp(`\\bdari\\s+(?:arah\\s+)?(${arahNama})\\b`, 'i').exec(narasi);
  const ke = new RegExp(`\\b(?:ke|menuju)\\s+(?:arah\\s+)?(${arahNama})\\b`, 'i').exec(narasi);
  const baku = (v) => (opts.arah || []).find((a) => a.toLowerCase() === v.toLowerCase());
  const cepat = /\bsecara\s+(perlahan|lambat|sedang|cepat)/i.exec(narasi)?.[1].toLowerCase();
  if (/sesuai arah panah/i.test(narasi)) out.notes.push('Teks menyebut arah panah. Buat panahnya di Citra & Peta.');

  // ── Potensi dampak ──
  const [jenis] = sec.dampak.split(/\s(?=di\b)/i);
  let sisa = jenis.replace(/banjir\s+(?:lahar(?:\s+(?:dingin|hujan))?)/gi, 'Banjir Lahar Hujan').replace(/(?:tanah\s+)?longsor/gi, 'Tanah Longsor');
  const dampak = [];
  [...(opts.dampak || [])].sort((a, b) => b.length - a.length).forEach((d) => {
    const re = new RegExp(`\\b${d.replace(/\s+/g, '\\s+')}\\b`, 'gi');
    if (re.test(sisa)) { dampak.push(d); sisa = sisa.replace(re, ' '); }
  });
  const takDikenal = sisa.replace(/\b(?:dan|serta|sekitarnya)\b/gi, ',').split(/[,.;/&]/).map((x) => x.trim()).filter((x) => placeKey(x).length > 2);
  if (takDikenal.length) {
    out.warnings.push(`Dampak "${takDikenal.join(', ')}" tidak ada di pilihan, jadi kalimat dampak memakai teks asli.`);
    out.dampakAsli = true;
  }
  const lok = { names: [], kecamatan: [] };
  if (sec.dampak) resolve(sec.dampak.slice(jenis.length), lok);
  const lokKec = uniq(lok.kecamatan);
  const sama = !lokKec.length || (lokKec.length === kecPd.length && lokKec.every((k) => kecPd.includes(k)));

  Object.assign(out.input, {
    kecPd,
    rincian: names.join(', '),
    intensitas: tertinggi?.id || '',
    levelMode: dipakai.length > 1 ? 'perKec' : 'same',
    kecLevel: dipakai.length > 1 ? Object.fromEntries(kecPd.map((k) => [k, levels[k] || tertinggi.level])) : {},
    petir: /petir|kilat|guntur/i.test(narasi),
    angin: /angin\s+kencang/i.test(narasi),
    arah: dari ? baku(dari[1]) : ke ? LAWAN_ARAH[baku(ke[1])] : '',
    kecepatan: cepat === 'lambat' ? 'perlahan' : cepat || 'perlahan',
    dampak: (opts.dampak || []).filter((d) => dampak.includes(d)),
    dampakLokasiMode: sama ? 'same' : 'custom',
    dampakKecamatan: sama ? [] : lokKec,
    dampakRincian: uniq(lok.names).join(', '),
  });
  if (!kecPd.length) out.warnings.push('Kecamatan terdampak belum terbaca. Pilih di form.');
  if (names.join(', ').length > 300) out.warnings.push('Rincian lokasi sangat panjang; periksa hasil PDF-nya.');
  return dipakai.length ? intensitas.filter((x) => dipakai.includes(x.level)).reverse().map((x) => x.level) : [tertinggi?.level].filter(Boolean);
}

/**
 * parseLewotobiText(teks, { groups, intensitas, dampak, arah, settings, learned, today })
 * → null bila kosong/tidak dikenali, atau { mode, date?, jamMulai?, durasiJam?, input, asli{narasi,dampak,rekomendasi[]},
 *   rekBawaan, dampakAsli, corrections[{from,to}], unknown[], warnings[], notes[] }
 * learned: { kunciNama: kecamatan } pilihan forecaster untuk nama yang tidak dikenal.
 */
export function parseLewotobiText(raw, opts) {
  const text = clean(raw);
  if (!text) return null;
  const sec = splitSections(text);
  const isPd = Boolean(sec.dampak) || /berpotensi\s+(?:terjadi\s+)?hujan|hujan\s+(?:dengan\s+)?intensitas/i.test(sec.narasi);
  if (!isPd && !/kondisi cuaca|cerah|berawan|hujan/i.test(sec.narasi)) return null;

  const out = { mode: isPd ? 'PD' : 'NORMAL', input: {}, warnings: [], notes: [], corrections: [], unknown: [], dampakAsli: false };
  const groups = opts.groups || [];
  const matcher = makePlaceMatcher(groups, opts.learned);
  parseWaktu(sec.narasi, out);
  let levels = [];
  if (isPd) levels = parsePd(sec, out, matcher, opts);
  else parseNormal(sec.narasi, out, matcher, groups);

  const rek = parseRekomendasi(sec.rekomendasi);
  const bawaan = buildRekomendasi(out.mode, opts.settings, levels);
  // Beda ejaan kecil dianggap sama dengan rekomendasi bawaan (ejaan bawaan yang dipakai).
  out.rekBawaan = !rek.length || (rek.length === bawaan.length && rek.every((r, i) => similar(r, bawaan[i]) >= 0.93));
  if (!rek.length) out.warnings.push('Bagian Rekomendasi tidak ada di teks; dipakai rekomendasi bawaan.');
  else if (rek.length > 5) out.warnings.push(`Rekomendasi di teks ${rek.length} poin; hanya 5 poin pertama yang bisa disimpan.`);
  const disebut = uniq((sec.rekomendasi.match(/\b(?:WASPADA|SIAGA|AWAS)\b/g) || []));
  if (levels.length && disebut.length && disebut.some((l) => !levels.includes(l))) {
    out.warnings.push(`Rekomendasi menyebut ${joinIndo(disebut)}, sedangkan intensitas hujannya ${joinIndo(levels)}.`);
  }
  if (out.date && opts.today && out.date !== opts.today) out.warnings.push('Tanggal di teks bukan hari ini. Perbaiki di form bila teks ini dipakai untuk terbitan baru.');

  out.asli = { narasi: sec.narasi, dampak: sec.dampak, rekomendasi: rek.slice(0, 5) };
  out.unknown = uniq(out.unknown);
  out.corrections = [...new Map(out.corrections.map((c) => [placeKey(c.from), c])).values()];
  return out;
}
