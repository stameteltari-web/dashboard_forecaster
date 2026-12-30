import React, { useEffect, useSyncExternalStore } from 'react';
import {
  BMKGSATU_URL, SIDEBAR_MIN_FRAME, SIDEBAR_WIDTH, getFrames, resetFrames, subscribeFrames,
} from '@/utils/bmkgsatuFrames';

/** Dipasang sekali di App selama pengguna login; bingkai ditutup saat logout. */
export default function BmkgSatuHost() {
  const { frames, active, rect, sidebar } = useSyncExternalStore(subscribeFrames, getFrames);
  useEffect(() => resetFrames, []);
  const crop = !sidebar && rect && rect.width >= SIDEBAR_MIN_FRAME ? SIDEBAR_WIDTH : 0;
  return frames.map((f) => {
    const shown = Boolean(rect) && f.path === active;
    return (
      <iframe
        key={`${f.path}#${f.version}`}
        title={`BMKGSatu ${f.path}`}
        src={BMKGSATU_URL + f.path}
        allow="clipboard-read; clipboard-write; fullscreen"
        tabIndex={shown ? 0 : -1}
        aria-hidden={!shown}
        data-bmkgsatu-aktif={shown || undefined}
        className="fixed z-10 border-0 bg-white"
        // Disembunyikan dengan visibility, bukan display:none, agar tata letak dan isian di dalamnya tetap.
        style={{
          top: rect?.top ?? 0,
          left: (rect?.left ?? 0) - crop,
          width: (rect?.width ?? 1024) + crop,
          clipPath: crop ? `inset(0 0 0 ${crop}px)` : undefined,
          height: rect?.height ?? 700,
          visibility: shown ? 'visible' : 'hidden',
          pointerEvents: shown ? 'auto' : 'none',
        }}
      />
    );
  });
}
