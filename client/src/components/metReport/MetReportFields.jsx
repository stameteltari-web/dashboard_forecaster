import React, { useState } from 'react';
import { Plus, RotateCcw, X } from 'lucide-react';
import { Button, SegmentedTabs, fieldClass } from '@/components/form';
import { EMPTY_LAYER, isPrecip, layerFeet, layersFromCloud, normWeather, stepVis, weatherGroups, weatherText } from '@/utils/metReportInput';

// [tulisan tombol, isi laporan]
const WX_CHIPS = [['NIL', 'NIL'], ['-RA', 'FBL RA'], ['RA', 'MOD RA'], ['+RA', 'HVY RA'], ['TS', 'TS'], ['-TSRA', 'FBL TSRA'], ['TSRA', 'MOD TSRA'], ['+TSRA', 'HVY TSRA'], ['VCTS', 'VCTS'], ['HZ', 'HZ'], ['BR', 'BR'], ['FG', 'FG']];
// Semua fenomena pada tabel WX SOP AWOS Lampiran III. Endapan memakai intensitas terpilih.
const WX_MORE = [
  ['Endapan', [['DZ', 'gerimis'], ['RA', 'hujan'], ['SHRA', 'hujan lokal (shower)'], ['TSRA', 'badai guntur + hujan'], ['RADZ', 'hujan + gerimis'], ['TSRAGR', 'badai guntur + hujan + es'], ['TSGR', 'badai guntur + hujan es'], ['GR', 'hujan es'], ['GS', 'hujan es kecil'], ['SHGR', 'hujan es lokal'], ['SN', 'salju'], ['SG', 'butir salju'], ['IC', 'kristal es'], ['PL', 'butir es'], ['FZRA', 'hujan membeku'], ['FZDZ', 'gerimis membeku'], ['UP', 'endapan tak dikenal']]],
  ['Pengabur pandangan', [['BR', 'halimun'], ['FG', 'kabut'], ['MIFG', 'kabut dangkal'], ['BCFG', 'kabut terpencar'], ['PRFG', 'kabut sebagian'], ['FZFG', 'kabut membeku'], ['HZ', 'udara kabur'], ['FU', 'asap'], ['VA', 'abu vulkanik'], ['DU', 'debu meluas'], ['SA', 'pasir'], ['DRDU', 'debu tertiup rendah'], ['DRSA', 'pasir tertiup rendah'], ['DRSN', 'salju tertiup rendah'], ['BLDU', 'debu tertiup'], ['BLSA', 'pasir tertiup'], ['BLSN', 'salju tertiup']]],
  ['Fenomena lain', [['TS', 'badai guntur tanpa hujan'], ['SQ', 'squall'], ['FC', 'belalai awan / puting beliung'], ['PO', 'pusaran debu/pasir'], ['DS', 'badai debu'], ['SS', 'badai pasir']]],
  ['Di sekitar bandara (VC)', [['VCTS', 'badai guntur'], ['VCSH', 'hujan lokal'], ['VCFG', 'kabut'], ['VCFC', 'belalai awan'], ['VCVA', 'abu vulkanik'], ['VCPO', 'pusaran debu/pasir'], ['VCDS', 'badai debu'], ['VCSS', 'badai pasir'], ['VCBLDU', 'debu tertiup'], ['VCBLSA', 'pasir tertiup']]],
];
const INTENS = [['FBL', 'ringan'], ['MOD', 'sedang'], ['HVY', 'berat']];
const VIS_QUICK = ['10 KM', '9 KM', '8 KM', '7 KM', '5 KM', '3 KM'];
const VIS_STEPS = [-1000, -500, -100, -50, 50, 100, 500, 1000];
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** Tombol pilihan untuk klik saja: Tab hanya berpindah antar kolom isian (permintaan pengguna). */
function Chip({ active, onClick, children, disabled, title }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-pressed={active}
      disabled={disabled}
      title={title}
      aria-label={title}
      onClick={onClick}
      className={`rounded-lg border px-2 py-1.5 font-mono text-xs font-bold transition disabled:opacity-40 ${active ? 'bg-[#1A499A] border-[#1A499A] text-white' : 'bg-white border-[#E6E7E8] text-[#182168] hover:border-[#1A499A]'}`}
    >
      {children}
    </button>
  );
}
const Chips = ({ label, inline, children }) => <div role="group" aria-label={label} className={inline ? 'contents' : 'flex flex-wrap items-center gap-1'}>{children}</div>;

/** Satu baris form: label di kiri (di atas bila sempit), isian + tombol pilihan di kanan. */
export function FormRow({ label, htmlFor, errors = [], hint, children }) {
  const shown = errors.filter(Boolean);
  const Tag = htmlFor ? 'label' : 'span';
  return (
    <div className="grid gap-x-3 gap-y-1 py-1.5 @lg:grid-cols-[88px_minmax(0,1fr)]">
      <Tag htmlFor={htmlFor} className="font-display text-xs font-semibold text-slate-600 @lg:pt-2">{label}</Tag>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">{children}</div>
        {shown.map((e) => <p key={e} className="mt-1 text-xs font-semibold text-[#DD101A]">{e}</p>)}
        {hint && !shown.length && <p className="mt-1 text-xs text-slate-600">{hint}</p>}
      </div>
    </div>
  );
}

/** "CB TO N NE AND E" ↔ daftar arah. null = RMK bukan pola ini. */
const cbDirs = (rmk) => {
  const m = rmk.match(/^CB TO ((?:(?:N|NE|E|SE|S|SW|W|NW)(?: AND )?\s?)+)$/);
  return m ? m[1].split(/\s+/).filter((d) => DIRS.includes(d)) : null;
};
const cbText = (dirs) => {
  const d = DIRS.filter((x) => dirs.includes(x));
  return d.length ? `CB TO ${d.length > 1 ? `${d.slice(0, -1).join(' ')} AND ` : ''}${d[d.length - 1]}` : 'NIL';
};

/** Pilihan cuaca: klik = tambah, klik lagi = lepas. TS dan endapan saling menggantikan karena satu kelompok. */
function WeatherPicker({ weather, set }) {
  const [pending, setPending] = useState('MOD');
  const groups = weatherGroups(weather);
  const isMain = (g) => g.code === 'TS' || isPrecip(g.code);
  const rain = groups.find((g) => isPrecip(g.code));
  const inten = rain?.inten || pending;
  const same = (a, b) => a.code === b.code && a.inten === b.inten;
  const write = (list) => set({ weather: list.length ? weatherText(list) : '' });
  const add = (g) => {
    const rest = groups.filter((x) => x.code !== g.code && !(isMain(x) && isMain(g)));
    write(isMain(g) ? [g, ...rest] : [...rest, g]);
  };
  const toggle = (text) => {
    if (text === 'NIL') { set({ weather: 'NIL' }); return; }
    const [g] = weatherGroups(text);
    if (groups.some((x) => same(x, g))) write(groups.filter((x) => !same(x, g)));
    else add(g);
  };
  const pickInten = (v) => {
    setPending(v);
    if (rain) write(groups.map((g) => (g === rain ? { ...g, inten: v } : g)));
  };
  return (
    <>
      <Chips inline label="Cuaca">
        {WX_CHIPS.map(([t, v]) => <Chip key={v} title={v} active={v === 'NIL' ? normWeather(weather) === 'NIL' : groups.some((x) => same(x, weatherGroups(v)[0]))} onClick={() => toggle(v)}>{t}</Chip>)}
      </Chips>
      <Chips inline label="Intensitas endapan">
        <span className="mx-0.5 h-5 w-px bg-[#E6E7E8]" aria-hidden="true" />
        {INTENS.map(([v, l]) => <Chip key={v} title={`${v} (${l})`} active={inten === v} onClick={() => pickInten(v)}>{v}</Chip>)}
        <select
          aria-label="Tambah cuaca lain"
          tabIndex={-1}
          value=""
          onChange={(e) => add({ code: e.target.value, inten: isPrecip(e.target.value) ? inten : '' })}
          className={fieldClass({ size: 'sm', className: '!w-[150px]' })}
        >
          <option value="">+ Cuaca lain…</option>
          {WX_MORE.map(([label, list]) => (
            <optgroup key={label} label={label}>
              {list.map(([code, name]) => <option key={code} value={code}>{code} – {name}</option>)}
            </optgroup>
          ))}
        </select>
      </Chips>
    </>
  );
}

/** Awan per lapisan: jumlah, tinggi, CB/TCU. Semua kosong = NSC. */
function CloudLayers({ layers, set, invalid }) {
  const write = (list) => set({ layers: list.length ? list : [{ ...EMPTY_LAYER }] });
  const patch = (i, p) => write(layers.map((l, k) => (k === i ? { ...l, ...p } : l)));
  const canAdd = layers.length < 5;
  const add = (after = layers.length - 1) => {
    if (!canAdd) return;
    write([...layers.slice(0, after + 1), { ...EMPTY_LAYER }, ...layers.slice(after + 1)]);
    setTimeout(() => document.getElementById(`mr-cloud-${after + 1}`)?.focus(), 0);
  };
  const box = 'data-[bad=true]:border-[#DD101A]';
  return (
    <>
      {layers.map((l, i) => {
        const ft = layerFeet(l.h);
        const blank = !l.amt && !l.h && !l.type;
        const bad = invalid && !blank;
        return (
          <div key={i} role="group" aria-label={`Lapisan awan ${i + 1}`} className="flex items-center gap-1">
            <select id={`mr-cloud-${i}`} data-enter="1" data-bad={bad && !l.amt} aria-label={`Jumlah awan lapisan ${i + 1}`} value={l.amt} onChange={(e) => patch(i, e.target.value === 'NCD' ? { amt: 'NCD', h: '', type: '' } : { amt: e.target.value })} className={fieldClass({ size: 'sm', mono: true, className: `!w-[74px] !px-2 ${box}` })}>
              <option value="">–</option>
              {['FEW', 'SCT', 'BKN', 'OVC'].map((a) => <option key={a} value={a}>{a}</option>)}
              <option value="VV">VER VIS</option>
              {l.amt === 'NCD' && <option value="NCD">NCD</option>}
            </select>
            <input
              id={`mr-cloud-h-${i}`}
              aria-label={`Tinggi awan lapisan ${i + 1} (ratusan kaki)`}
              data-bad={bad && (ft == null || ft % 100 !== 0)}
              inputMode="numeric"
              autoComplete="off"
              value={l.h}
              placeholder="017"
              onChange={(e) => patch(i, { h: e.target.value.replace(/\D/g, '').slice(0, 5) })}
              onPaste={(e) => {
                // Tempel sandi "FEW012CB BKN015" langsung menjadi lapisan.
                const text = e.clipboardData.getData('text').toUpperCase();
                if (/(FEW|SCT|BKN|OVC|VV)\s?\d/.test(text)) { e.preventDefault(); write(layersFromCloud(text)); }
              }}
              onKeyDown={(e) => { if (e.key === '+') { e.preventDefault(); add(i); } }}
              className={fieldClass({ size: 'sm', mono: true, className: `!w-[56px] !px-2 ${box}` })}
            />
            <span className="w-[56px] font-mono text-xs text-slate-600">{ft ? `${ft} FT` : '× 100'}</span>
            <select data-enter="1" aria-label={`CB/TCU lapisan ${i + 1}`} value={l.type} onChange={(e) => patch(i, { type: e.target.value })} onKeyDown={(e) => { if (e.key === '+') { e.preventDefault(); add(i); } }} className={fieldClass({ size: 'sm', mono: true, className: '!w-[88px] !px-2' })}>
              <option value="">Non CB</option>
              <option value="CB">CB</option>
              <option value="TCU">TCU</option>
            </select>
            <button type="button" tabIndex={-1} aria-label={`Hapus lapisan ${i + 1}`} title="Hapus lapisan" disabled={layers.length === 1 && blank} onClick={() => write(layers.filter((_, k) => k !== i))} className="rounded-lg p-1 text-slate-500 transition hover:bg-[#DD101A]/10 hover:text-[#DD101A] disabled:opacity-30">
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        );
      })}
      <Button tabIndex={-1} variant="secondary" size="sm" icon={Plus} onClick={() => add()} disabled={!canAdd}>Tambah lapisan</Button>
      {layers.every((l) => !l.amt && !l.h && !l.type) && <span className="text-xs text-slate-600">Kosong = NSC</span>}
    </>
  );
}

/**
 * Form isian MET REPORT, dipakai mode Input manual dan Bantuan METAR: satu form panjang tanpa judul bagian.
 * form = isian mentah (boleh sandi singkat), norm = isian baku.
 */
export default function MetReportFields({ form, norm, errors, set, commit, time, aerodromes, pressure, calc, setPress, diff }) {
  const mini = (id, text) => <label htmlFor={id} className="text-xs font-semibold text-slate-600">{text}</label>;
  const input = (key, width, placeholder, { mini: text, label, numeric, skip } = {}) => (
    <div className={`flex items-center gap-1.5 ${width.includes('flex-1') ? 'flex-1 min-w-[180px]' : ''}`}>
      {text && mini(`mr-${key}`, text)}
      <input
        id={`mr-${key}`}
        aria-label={label}
        aria-invalid={Boolean(errors[key])}
        value={form[key]}
        placeholder={placeholder}
        inputMode={numeric ? 'numeric' : undefined}
        autoComplete="off"
        spellCheck={false}
        data-skip-enter={skip ? '1' : undefined}
        onChange={(e) => set({ [key]: e.target.value.toUpperCase() })}
        onBlur={commit}
        className={fieldClass({ size: 'sm', mono: true, invalid: Boolean(errors[key]), className: width.includes('flex-1') ? '' : `!px-2.5 ${width}` })}
      />
    </div>
  );
  const press = (key, value, width, { invalid, skip, placeholder, label, onFocus } = {}) => (
    <input
      id={`mr-${key}`}
      aria-label={label}
      aria-invalid={Boolean(invalid)}
      data-skip-enter={skip ? '1' : undefined}
      inputMode="decimal"
      autoComplete="off"
      value={value}
      placeholder={placeholder}
      onFocus={onFocus}
      onChange={(e) => setPress(key, e.target.value)}
      className={fieldClass({ size: 'sm', mono: true, invalid, className: `!px-2.5 ${width}` })}
    />
  );
  const iso = form.tanggal.split('/').reverse().join('-');
  const dirs = cbDirs(norm.rmk) || [];
  const manualPressure = pressure.qfe != null || pressure.qnhInch != null || pressure.qfeInch != null;
  const unit = (t) => <span className="text-xs text-slate-600">{t}</span>;

  return (
    <>
      <FormRow label="Jenis">
        <SegmentedTabs tabIndex={-1} size="sm" items={[{ id: 'MET REPORT', label: 'MET REPORT' }, { id: 'SPECIAL REPORT', label: 'SPECIAL' }]} value={form.jenis} onChange={time.setJenis} />
        <SegmentedTabs tabIndex={-1} size="sm" items={[{ id: 'baru', label: 'Baru' }, { id: 'cor', label: 'COR' }]} value={form.cor ? 'cor' : 'baru'} onChange={(v) => set({ cor: v === 'cor' })} />
        <select id="mr-icao" aria-label="Bandara" value={form.icao} onChange={(e) => set({ icao: e.target.value })} className={fieldClass({ size: 'sm', className: '!w-auto max-w-[190px]' })}>
          {aerodromes.map((a) => <option key={a.icao} value={a.icao}>{a.icao} · {a.name}</option>)}
        </select>
      </FormRow>

      <FormRow label="Waktu (UTC)" errors={[errors.jam]}>
        <input id="mr-tanggal" aria-label="Tanggal (UTC)" type="date" value={iso} onChange={(e) => set({ tanggal: e.target.value.split('-').reverse().join('/') })} className={fieldClass({ size: 'sm', className: '!w-[140px] !px-2.5' })} />
        {input('jam', '!w-[72px]', '0600', { numeric: true, label: 'Jam (UTC)' })}
        <Chips label="Jam pengamatan">
          {time.slots.map((s) => <Chip key={s.id} active={norm.jam === s.jam && form.tanggal === s.tanggal} onClick={() => set({ jam: s.jam, tanggal: s.tanggal })}>{s.label}</Chip>)}
        </Chips>
      </FormRow>

      <FormRow label="Angin" htmlFor="mr-wind" errors={[errors.wind, errors.windMax && `MAX: ${errors.windMax}`, errors.windMin && `MNM: ${errors.windMin}`, errors.windVar && `VRB: ${errors.windVar}`]}>
        {input('wind', '!w-[104px]', '32011')}
        {input('windMax', '!w-12', '–', { mini: 'MAX', numeric: true, skip: true })}
        {input('windMin', '!w-12', '–', { mini: 'MNM', numeric: true, skip: true })}
        {input('windVar', '!w-[132px]', '280V350', { mini: 'VRB', skip: true })}
        <Chips label="Angin"><Chip active={norm.wind === 'CALM'} onClick={() => set({ wind: 'CALM', windMax: '', windMin: '', windVar: '' })}>CALM</Chip></Chips>
      </FormRow>

      <FormRow label="Jarak pandang" htmlFor="mr-vis" errors={[errors.vis, errors.rvr && `RVR: ${errors.rvr}`]}>
        {input('vis', '!w-[104px]', '10 / 4500')}
        <Chips label="Jarak pandang">
          {VIS_QUICK.map((v) => <Chip key={v} active={norm.vis === v} onClick={() => set({ vis: v })}>{v}</Chip>)}
          <Chip active={norm.vis === 'CAVOK'} onClick={() => set({ vis: 'CAVOK', weather: 'NIL', layers: [{ ...EMPTY_LAYER }] })}>CAVOK</Chip>
        </Chips>
        <Chips label="Ubah jarak pandang (M)">
          {VIS_STEPS.map((d) => {
            const next = stepVis(form.vis, d);
            const text = `${d > 0 ? '+' : '−'}${Math.abs(d)}`;
            return <Chip key={d} title={next ? `${text} M menjadi ${next}` : `${text} M`} disabled={!next} onClick={() => set({ vis: next })}>{text}</Chip>;
          })}
          <span className="pl-0.5">{unit('M')}</span>
        </Chips>
        {input('rvr', '!w-[126px]', 'bila ada', { mini: 'RVR', skip: true })}
      </FormRow>

      <FormRow label="Cuaca" htmlFor="mr-weather" errors={[errors.weather]}>
        <div className="flex flex-wrap items-center gap-1">
          {input('weather', '!w-[190px]', '+TSRA')}
          <WeatherPicker weather={norm.weather} set={set} />
        </div>
      </FormRow>

      <FormRow label="Awan" htmlFor="mr-cloud-0" errors={[errors.cloud]}>
        <CloudLayers layers={form.layers} set={set} invalid={Boolean(errors.cloud)} />
      </FormRow>

      <FormRow
        label="Suhu & tekanan"
        errors={[errors.t && `TT: ${errors.t}`, errors.dp && `TD: ${errors.dp}`, calc.badQnh && 'QNH: isi angka, mis. 1008.4', calc.badQfe && 'QFE: isi angka, mis. 995.6', calc.order && 'QFE lebih besar dari QNH']}
        hint={calc.qfeAuto && diff != null ? `QFE perkiraan (QNH − ${String(diff).replace('.', ',')} hPa); ganti dengan barometer.` : ''}
      >
        <div className="flex items-center gap-1.5">
          {input('t', '!w-12', '31', { mini: 'TT', numeric: true })}
          {input('dp', '!w-12', '27', { mini: 'TD', numeric: true })}
          {unit('°C')}
        </div>
        <div className="flex items-center gap-1.5">
          {mini('mr-qnh', 'QNH')}
          {press('qnh', pressure.qnh, '!w-[82px]', { invalid: calc.badQnh, placeholder: '1008.4' })}
          {press('qnhInch', calc.qnhInch, '!w-[66px]', { skip: true, placeholder: 'inHg', label: 'QNH (inHg)' })}
        </div>
        <div className="flex items-center gap-1.5">
          {mini('mr-qfe', 'QFE')}
          {press('qfe', calc.qfeAuto ? (calc.qfe ?? '') : pressure.qfe, '!w-[82px]', { invalid: calc.badQfe || calc.order, placeholder: '995.6', onFocus: (e) => { if (calc.qfeAuto) e.target.select(); } })}
          {press('qfeInch', calc.qfeInch, '!w-[66px]', { skip: true, placeholder: 'inHg', label: 'QFE (inHg)' })}
        </div>
        {manualPressure && <Button tabIndex={-1} variant="ghost" size="sm" icon={RotateCcw} onClick={() => setPress('auto')}>Hitung otomatis</Button>}
      </FormRow>

      <FormRow label="RMK" htmlFor="mr-rmk" errors={[errors.rmk]}>
        {input('rmk', 'flex-1', 'NIL')}
        <Chips label="RMK">
          <Chip active={norm.rmk === 'NIL'} onClick={() => set({ rmk: 'NIL' })}>NIL</Chip>
          <Chip active={norm.rmk === 'CB OVER THE FIELD'} onClick={() => set({ rmk: 'CB OVER THE FIELD' })}>CB OVER THE FIELD</Chip>
        </Chips>
        <Chips label="Arah CB">
          <span className="font-mono text-xs font-bold text-slate-600 pr-0.5">CB TO</span>
          {DIRS.map((d) => <Chip key={d} active={dirs.includes(d)} onClick={() => set({ rmk: cbText(dirs.includes(d) ? dirs.filter((x) => x !== d) : [...dirs, d]) })}>{d}</Chip>)}
        </Chips>
      </FormRow>

      <FormRow label="TREND" htmlFor="mr-trend" errors={[errors.trend]}>
        {input('trend', 'flex-1', 'TEMPO TL0730 1500 +TSRA')}
        <Chips label="TREND"><Chip active={norm.trend === 'NOSIG'} onClick={() => set({ trend: 'NOSIG' })}>NOSIG</Chip></Chips>
      </FormRow>
    </>
  );
}
