/** Variabel form → pilihan "Data form" di editor visual: hanya yang berupa teks/angka, daftar teks, atau gambar. */
const SKIP = /^(theme|data\.tgl_id|data\.status_qc|assets\.(items|baseUrl)|data\.custom_images.*|computed\.source)$/;

const readPath = (root, key) => key.replace(/\[(\d+)\]/g, '.$1').split('.').reduce((v, k) => (v === null || v === undefined ? undefined : v[k]), root);
/** computed.days[0].label → computed?.days?.[0]?.label (data kosong tidak membuat slide gagal dirender) */
const safePath = (key) => key.replace(/\[(\d+)\]/g, '.[$1]').replace(/\./g, '?.');

export function buildDataFields(fields, context) {
  return (fields || []).filter((f) => !SKIP.test(f.key) && !/\(raw\)/i.test(f.label) && /^[a-z_][\w.[\]]*$/i.test(f.key)).flatMap((f) => {
    const path = safePath(f.key);
    if (f.key.startsWith('assets.')) return [{ key: f.key, label: f.label, expression: `${path} ?? ''`, isImage: true, sample: 'Gambar dari sistem' }];
    const value = readPath(context, f.key);
    if (Array.isArray(value)) {
      if (!value.length || value.some((v) => typeof v !== 'string')) return [];
      return [{ key: f.key, label: f.label, expression: `(${path} || []).join('\\n')`, sample: value.join(' · ') }];
    }
    if ((typeof value !== 'string' && typeof value !== 'number') || value === '' || String(value).includes('|||')) return [];
    return [{ key: f.key, label: f.label, expression: `${path} ?? '-'`, sample: String(value) }];
  });
}
