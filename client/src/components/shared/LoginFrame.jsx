import React from 'react';

/** Susunan halaman login: tab logo, judul portal di kiri, kartu login (children) di kanan, footer key visual BMKG. */
export default function LoginFrame({ background, children }) {
  return (
    <div className={`relative flex min-h-dvh flex-col overflow-hidden text-white ${background}`}>
      <img
        src="/supergraphic.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 -left-32 w-[44rem] max-w-none opacity-10 brightness-0 invert"
      />

      <div className="relative self-start rounded-br-[2.25rem] bg-[#EDEDED] py-3 pl-6 pr-8 shadow-[4px_4px_14px_rgb(14_20_64/0.4)]">
        <img src="/bmkg-logo.png" alt="BMKG" className="h-16 w-auto lg:h-20" />
      </div>

      <div className="relative mx-auto grid w-full max-w-5xl flex-1 items-center gap-8 px-4 py-8 lg:grid-cols-[1.1fr_1fr] lg:gap-10">
        <div className="text-center lg:text-left">
          <p className="font-display text-3xl font-bold leading-tight text-[#FAC016] lg:text-5xl">Portal Operasional</p>
          <p className="mx-auto mt-3 max-w-md text-base text-white/85 lg:mx-0 lg:text-lg">
            Produksi, QC, dan arsip informasi cuaca Stasiun Meteorologi Kelas I El Tari Kupang.
          </p>
        </div>
        <div className="flex justify-center lg:justify-end">{children}</div>
      </div>

      <footer className="relative">
        <div className="seam" />
        <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 px-6 py-3 text-sm text-white/85">
          <span>www.bmkg.go.id</span><span>@InfoBMKGEltari</span><span>© Humas Stamet Eltari</span>
        </div>
      </footer>
    </div>
  );
}
