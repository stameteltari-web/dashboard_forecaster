// ==UserScript==
// @name         Portal Forecaster El Tari - Penghubung BMKGSatu
// @namespace    portal-forecaster-eltari
// @version      1.0.2
// @description  Mengisi formulir Sinoptik BMKGSatu dari template portal. Tidak menekan tombol kirim dan tidak membaca akun.
// @match        https://bmkgsatu.bmkg.go.id/*
// @updateURL    __PORTAL__/api/bmkgsatu/skrip/__SKEMA__/bmkgsatu.user.js
// @downloadURL  __PORTAL__/api/bmkgsatu/skrip/__SKEMA__/bmkgsatu.user.js
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';
  // Hanya bekerja di dalam iframe portal, dan hanya menjawab pesan dari alamat portal tempat skrip ini dipasang.
  if (window.top === window) return;
  const PORTAL = '__PORTAL__';
  const VERSI = '1.0.2';

  const tick = (vm) => new Promise((resolve) => { vm.$nextTick(() => resolve()); });
  const salin = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));

  const AWAN = { rendah: 'awan_rendah', menengah: 'awan_menengah', tinggi: 'awan_tinggi' };
  const UTAMA = { rendah: 'CL', menengah: 'CM', tinggi: 'CH' };
  const INPUT = {
    cuaca: ['present_weather_ww', 'past_weather_w1', 'past_weather_w2'],
    langit: ['cloud_cover_oktas_m'],
    tanah: ['land_cond'],
  };
  const PENANDA = {
    cuaca: ['present_weather_ww', 'past_weather_w1', 'past_weather_w2'],
    langit: ['cloud_cover_oktas_m'],
    rendah: ['cloud_low_type_cl'],
    menengah: ['cloud_med_type_cm'],
    tinggi: ['cloud_high_type_ch'],
    tanah: ['land_cond'],
  };

  /** Komponen Vue formulir Sinoptik, atau null bila formulirnya belum terbuka. */
  function formulir() {
    const el = document.getElementById('wind_dir_deg_dd');
    let vm = el && el.__vue__;
    while (vm && !(vm.input_data && vm.awan_rendah && vm.awan_menengah && vm.awan_tinggi)) vm = vm.$parent;
    return vm || null;
  }

  const terkunci = (bagian) => PENANDA[bagian].some((id) => {
    const el = document.getElementById(id);
    return !el || el.classList.contains('ant-select-disabled');
  });

  function baca(vm) {
    const data = {};
    for (const [bagian, kunci] of Object.entries(INPUT)) {
      data[bagian] = Object.fromEntries(kunci.map((k) => [k, salin(vm.input_data[k])]));
    }
    for (const [bagian, nama] of Object.entries(AWAN)) data[bagian] = salin(vm[nama]);
    return data;
  }

  function set(vm, target, kunci, nilai) {
    if (!(kunci in target)) return;
    if (nilai && typeof nilai === 'object') {
      for (const [i, v] of Object.entries(nilai)) if (i in target[kunci]) vm.$set(target[kunci], i, v);
    } else {
      vm.$set(target, kunci, nilai);
    }
  }

  /**
   * Urutannya penting: formulir mengosongkan atau mengunci lapisan awan saat tutupan langit, CL/CM/CH, atau sakelar
   * lapisan berubah. Awan rendah terakhir karena formulir mencocokkan CL dengan CM/CH hanya saat CL diisi.
   * Kunci diperiksa tepat sebelum tiap bagian diisi, bukan sekali di awal.
   */
  async function isi(vm, data) {
    const hasil = { terisi: [], berbeda: [], dilewati: [] };
    const urutan = ['langit', 'cuaca', 'tanah', 'tinggi', 'menengah', 'rendah'].filter((b) => data[b] && typeof data[b] === 'object');
    for (const b of urutan) {
      const awan = AWAN[b];
      if (terkunci(b)) {
        if (!sama(data[b], baca(vm)[b])) hasil.dilewati.push(b);
        continue;
      }
      if (awan) {
        set(vm, vm[awan], UTAMA[b], data[b][UTAMA[b]]);
        await tick(vm);
        for (const k of ['cloud_2', 'cloud_3']) if (k in data[b]) set(vm, vm[awan], k, Boolean(data[b][k]));
        await tick(vm);
        for (const [k, v] of Object.entries(data[b])) if (![UTAMA[b], 'cloud_2', 'cloud_3'].includes(k)) set(vm, vm[awan], k, v);
      } else {
        for (const k of INPUT[b]) set(vm, vm.input_data, k, data[b][k]);
      }
      await tick(vm);
    }
    // Mengisi CM atau CH saja tidak membuat formulir memeriksa ulang CL dan CH; tanpa ini peringatan lama tertinggal.
    if (typeof vm.checkValidate === 'function') {
      for (const [b, id] of [['rendah', 'cloud_low_type_cl'], ['menengah', 'cloud_med_type_cm'], ['tinggi', 'cloud_high_type_ch']]) {
        vm.checkValidate({ target: { value: vm[AWAN[b]][UTAMA[b]] } }, id);
      }
    }
    const kini = baca(vm);
    for (const b of urutan) if (!hasil.dilewati.includes(b)) hasil[sama(data[b], kini[b]) ? 'terisi' : 'berbeda'].push(b);
    tandai([...hasil.terisi, ...hasil.berbeda]);
    return hasil;
  }

  const kosong = (v) => v === null || v === undefined || v === '' || v === false;
  function sama(mau, kini) {
    return Object.entries(mau).every(([k, v]) => {
      const ada = kini == null ? undefined : kini[k];
      if (v && typeof v === 'object') return sama(v, ada);
      return (kosong(v) && kosong(ada)) || String(v) === String(ada);
    });
  }

  function tandai(bagian) {
    if (!document.getElementById('portal-eltari-gaya')) {
      const gaya = document.createElement('style');
      gaya.id = 'portal-eltari-gaya';
      gaya.textContent = '.portal-eltari-terisi{outline:2px solid #FAC016;outline-offset:3px;border-radius:6px}';
      document.head.appendChild(gaya);
    }
    document.querySelectorAll('.portal-eltari-terisi').forEach((el) => el.classList.remove('portal-eltari-terisi'));
    for (const b of bagian) {
      for (const id of PENANDA[b]) {
        const el = document.getElementById(id);
        const kotak = b in AWAN ? el && el.closest('.card') : el;
        if (kotak) kotak.classList.add('portal-eltari-terisi');
      }
    }
  }

  window.addEventListener('message', async (event) => {
    if (event.origin !== PORTAL || event.source !== window.parent) return;
    const pesan = event.data;
    if (!pesan || pesan.app !== 'portal-bmkgsatu' || !pesan.id) return;
    const jawab = (hasil) => event.source.postMessage({ app: 'portal-bmkgsatu', balasan: pesan.id, versi: VERSI, ...hasil }, PORTAL);
    try {
      const vm = formulir();
      if (pesan.aksi === 'ping') jawab({ ok: true, formulir: Boolean(vm) });
      else if (!vm) jawab({ ok: false, pesan: 'Formulir Sinoptik belum terbuka. Pilih stasiun, tanggal, dan jam dulu.' });
      else if (pesan.aksi === 'baca') jawab({ ok: true, data: baca(vm) });
      else if (pesan.aksi === 'isi') {
        const sebelum = baca(vm);
        jawab({ ok: true, sebelum, ...await isi(vm, pesan.data || {}) });
      }
    } catch (err) {
      jawab({ ok: false, pesan: `Formulir tidak bisa diisi: ${err.message}` });
    }
  });
}());
