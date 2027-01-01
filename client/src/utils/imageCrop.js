// Hitungan kotak potong (satuan piksel gambar asli) dan ekspor hasilnya.
const PREFIX = 'potongGambar:v1:';
const MAX_SISI = 2400;

const batasi = (v, min, max) => Math.min(max, Math.max(min, v));

export const kotakPenuh = (img) => ({ x: 0, y: 0, w: img.w, h: img.h });
export const adalahPenuh = (k, img) => k.x < 1 && k.y < 1 && k.w > img.w - 1 && k.h > img.h - 1;
export const sisiMin = (img) => Math.max(8, Math.min(img.w, img.h) * 0.03);

/** Kotak dari satu sudut tetap ke titik penunjuk. rasio = lebar/tinggi, atau null untuk bebas. */
export function kotakDariSudut(sudut, titik, rasio, img) {
  const kiri = titik.x < sudut.x;
  const atas = titik.y < sudut.y;
  const ruangX = kiri ? sudut.x : img.w - sudut.x;
  const ruangY = atas ? sudut.y : img.h - sudut.y;
  const min = sisiMin(img);
  let w = batasi(Math.abs(titik.x - sudut.x), Math.min(min, ruangX), ruangX);
  let h = batasi(Math.abs(titik.y - sudut.y), Math.min(min, ruangY), ruangY);
  if (rasio) {
    w = Math.min(Math.max(w, h * rasio), ruangX, ruangY * rasio);
    h = w / rasio;
  }
  return { x: kiri ? sudut.x - w : sudut.x, y: atas ? sudut.y - h : sudut.y, w, h };
}

/** Geser satu sisi (n/s/e/w) tanpa mengunci rasio. */
export function geserSisi(k, sisi, titik, img) {
  const min = sisiMin(img);
  const kanan = k.x + k.w;
  const bawah = k.y + k.h;
  if (sisi === 'w') { const x = batasi(titik.x, 0, kanan - min); return { ...k, x, w: kanan - x }; }
  if (sisi === 'e') return { ...k, w: batasi(titik.x, k.x + min, img.w) - k.x };
  if (sisi === 'n') { const y = batasi(titik.y, 0, bawah - min); return { ...k, y, h: bawah - y }; }
  return { ...k, h: batasi(titik.y, k.y + min, img.h) - k.y };
}

export const pindahKotak = (k, dx, dy, img) => ({
  ...k, x: batasi(k.x + dx, 0, img.w - k.w), y: batasi(k.y + dy, 0, img.h - k.h),
});

/** Ubah kotak ke rasio tertentu dengan titik tengah yang sama. */
export function pasRasio(k, rasio, img) {
  if (!rasio) return k;
  const w = Math.min(k.w, k.h * rasio);
  const h = w / rasio;
  return pindahKotak({ x: k.x + (k.w - w) / 2, y: k.y + (k.h - h) / 2, w, h }, 0, 0, img);
}

// Posisi terakhir disimpan per jenis gambar dan per bentuk gambar asli: peta dari sumber yang sama
// selalu sebentuk, sedangkan gambar yang sudah dipotong atau dari sumber lain tidak ikut memakainya.
const kunciPosisi = (id, img) => `${PREFIX}${id}:${(img.w / img.h).toFixed(2)}`;

export function bacaPosisi(id, img) {
  try {
    const p = JSON.parse(localStorage.getItem(kunciPosisi(id, img)));
    if (!p || ![p.x, p.y, p.w, p.h].every(Number.isFinite) || p.w <= 0 || p.h <= 0 || p.x < 0 || p.y < 0 || p.x + p.w > 1.001 || p.y + p.h > 1.001) return null;
    return { kotak: { x: p.x * img.w, y: p.y * img.h, w: p.w * img.w, h: p.h * img.h }, rasio: p.rasio || null };
  } catch {
    return null;
  }
}

export function simpanPosisi(id, img, k, rasio) {
  try {
    if (adalahPenuh(k, img)) localStorage.removeItem(kunciPosisi(id, img));
    else localStorage.setItem(kunciPosisi(id, img), JSON.stringify({ x: k.x / img.w, y: k.y / img.h, w: k.w / img.w, h: k.h / img.h, rasio }));
  } catch { /* posisi tidak diingat */ }
}

const keBlob = (canvas, tipe, mutu) => new Promise((resolve, reject) => {
  canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Gambar gagal diproses.'))), tipe, mutu);
});

/** Potong elemen <img> menjadi File ≤ maxBytes: PNG bila muat, selain itu JPEG. */
export async function eksporPotongan(el, k, maxBytes) {
  const x = Math.round(k.x);
  const y = Math.round(k.y);
  const w = Math.max(1, Math.min(Math.round(k.w), el.naturalWidth - x));
  const h = Math.max(1, Math.min(Math.round(k.h), el.naturalHeight - y));
  for (let sisi = MAX_SISI; sisi >= 600; sisi *= 0.75) {
    const skala = Math.min(1, sisi / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * skala));
    canvas.height = Math.max(1, Math.round(h * skala));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(el, x, y, w, h, 0, 0, canvas.width, canvas.height);
    const png = await keBlob(canvas, 'image/png');
    if (png.size <= maxBytes) return new File([png], 'potongan.png', { type: 'image/png' });
    const jpg = await keBlob(canvas, 'image/jpeg', 0.92);
    if (jpg.size <= maxBytes) return new File([jpg], 'potongan.jpg', { type: 'image/jpeg' });
  }
  throw new Error('Hasil potongan masih terlalu besar.');
}
