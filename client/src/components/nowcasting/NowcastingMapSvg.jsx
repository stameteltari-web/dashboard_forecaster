import React, { useMemo, useState } from 'react';
import { normalizeRegionName } from '../../utils/nowcastingHelpers';

const COLORS = {
  peringatan: '#FF9900',
  meluas: '#FFFF00',
  normal: '#A9D08E',
};

function getRings(geometry) {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return [geometry.coordinates];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates;
  return [];
}

function getFeatureBounds(geometry) {
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  const polys = getRings(geometry);
  for (const poly of polys) {
    for (const ring of poly) {
      for (const pt of ring) {
        const [lon, lat] = pt;
        if (lon < minLon) minLon = lon;
        if (lon > maxLon) maxLon = lon;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
    }
  }
  return {
    minLon,
    maxLon,
    minLat,
    maxLat,
    cx: (minLon + maxLon) / 2,
    cy: (minLat + maxLat) / 2,
  };
}

function projectToPath(geometry, bbox, box) {
  const { minLon, maxLon, minLat, maxLat } = bbox;
  const lonSpan = Math.max(0.0001, maxLon - minLon);
  const latSpan = Math.max(0.0001, maxLat - minLat);
  const pad = 6;
  const innerW = box.w - pad * 2;
  const innerH = box.h - pad * 2;
  const scale = Math.min(innerW / lonSpan, innerH / latSpan);
  const offsetX = box.x + pad + (innerW - lonSpan * scale) / 2;
  const offsetY = box.y + pad + (innerH - latSpan * scale) / 2;

  const projectPt = ([lon, lat]) => {
    const x = offsetX + (lon - minLon) * scale;
    const y = offsetY + (maxLat - lat) * scale;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  };

  const polys = getRings(geometry);
  const dParts = [];
  for (const poly of polys) {
    for (const ring of poly) {
      if (!ring.length) continue;
      dParts.push('M' + ring.map(projectPt).join('L') + 'Z');
    }
  }
  return dParts.join(' ');
}

function projectPoint([lon, lat], bbox, box) {
  const { minLon, maxLon, minLat, maxLat } = bbox;
  const lonSpan = Math.max(0.0001, maxLon - minLon);
  const latSpan = Math.max(0.0001, maxLat - minLat);
  const pad = 6;
  const innerW = box.w - pad * 2;
  const innerH = box.h - pad * 2;
  const scale = Math.min(innerW / lonSpan, innerH / latSpan);
  const offsetX = box.x + pad + (innerW - lonSpan * scale) / 2;
  const offsetY = box.y + pad + (innerH - latSpan * scale) / 2;
  return [
    offsetX + (lon - minLon) * scale,
    offsetY + (maxLat - lat) * scale,
  ];
}

// NTT 4-panel inset layout matching the reference infographic
const NTT_PANELS = [
  {
    id: 'flores',
    title: 'P. Flores',
    hasBorder: true,
    box: { x: 8, y: 26, w: 690, h: 205 },
    bbox: { minLon: 119.75, maxLon: 125.25, minLat: -9.05, maxLat: -8.05 },
    match: (cx, cy) => cy > -9.08 && cx >= 119.5 && cx <= 125.4,
  },
  {
    id: 'timor',
    title: '',
    hasBorder: false,
    box: { x: 8, y: 238, w: 465, h: 420 },
    bbox: { minLon: 122.65, maxLon: 125.25, minLat: -11.0, maxLat: -8.88 },
    match: (cx, cy) => cy <= -8.88 && cx >= 122.5,
  },
  {
    id: 'sumba',
    title: 'P. Sumba',
    hasBorder: true,
    box: { x: 242, y: 492, w: 288, h: 168 },
    bbox: { minLon: 118.85, maxLon: 120.95, minLat: -10.45, maxLat: -9.2 },
    match: (cx, cy) => cx < 121.2 && cy <= -9.08,
  },
  {
    id: 'sabu',
    title: 'Sabu',
    hasBorder: true,
    box: { x: 544, y: 492, w: 154, h: 168 },
    bbox: { minLon: 121.4, maxLon: 122.35, minLat: -10.8, maxLat: -10.25 },
    match: (cx, cy) => cx >= 121.2 && cx < 122.5 && cy <= -9.08,
  },
];

export default function NowcastingMapSvg({
  geojson,
  meta,
  peringatanSet,
  meluasSet,
  interactive = false,
  onFeatureClick,
  width = 710,
  height = 670,
}) {
  const [hovered, setHovered] = useState(null);
  const kabKey = meta?.kabKey || 'WADMKK';
  const kecKey = meta?.kecKey || 'WADMKC';
  const layoutMode = meta?.layoutMode || 'ntt_inset';

  const renderedPanels = useMemo(() => {
    const features = geojson?.features || [];
    if (features.length === 0) return [];

    const enriched = features.map((f, idx) => {
      const props = f.properties || {};
      const kab = String(props[kabKey] || '').trim();
      const kec = String(props[kecKey] || '').trim();
      const bounds = getFeatureBounds(f.geometry);
      return { f, idx, kab, kec, bounds };
    });

    if (layoutMode === 'full') {
      let minLon = Infinity;
      let maxLon = -Infinity;
      let minLat = Infinity;
      let maxLat = -Infinity;
      for (const item of enriched) {
        if (item.bounds.minLon < minLon) minLon = item.bounds.minLon;
        if (item.bounds.maxLon > maxLon) maxLon = item.bounds.maxLon;
        if (item.bounds.minLat < minLat) minLat = item.bounds.minLat;
        if (item.bounds.maxLat > maxLat) maxLat = item.bounds.maxLat;
      }
      const bbox = { minLon, maxLon, minLat, maxLat };
      const box = { x: 12, y: 12, w: width - 24, h: height - 24 };
      const kabCentroids = new Map();
      const paths = enriched.map((item) => {
        if (item.kab) {
          if (!kabCentroids.has(item.kab)) kabCentroids.set(item.kab, []);
          kabCentroids.get(item.kab).push([item.bounds.cx, item.bounds.cy]);
        }
        return {
          ...item,
          d: projectToPath(item.f.geometry, bbox, box),
        };
      });
      const labels = Array.from(kabCentroids.entries()).map(([kab, pts]) => {
        const avgLon = pts.reduce((s, p) => s + p[0], 0) / pts.length;
        const avgLat = pts.reduce((s, p) => s + p[1], 0) / pts.length;
        const [x, y] = projectPoint([avgLon, avgLat], bbox, box);
        return { kab: kab.replace(/^Kabupaten\s+/i, '').toUpperCase(), x, y };
      });
      return [{ id: 'full', title: '', hasBorder: false, box, paths, labels }];
    }

    // NTT Inset Mode
    return NTT_PANELS.map((panel) => {
      const panelItems = enriched.filter((item) => panel.match(item.bounds.cx, item.bounds.cy));
      const kabCentroids = new Map();
      const paths = panelItems.map((item) => {
        if (item.kab) {
          if (!kabCentroids.has(item.kab)) kabCentroids.set(item.kab, []);
          kabCentroids.get(item.kab).push([item.bounds.cx, item.bounds.cy]);
        }
        return {
          ...item,
          d: projectToPath(item.f.geometry, panel.bbox, panel.box),
        };
      });
      const labels = Array.from(kabCentroids.entries()).map(([kab, pts]) => {
        const avgLon = pts.reduce((s, p) => s + p[0], 0) / pts.length;
        const avgLat = pts.reduce((s, p) => s + p[1], 0) / pts.length;
        const [x, y] = projectPoint([avgLon, avgLat], panel.bbox, panel.box);
        return { kab: kab.replace(/^Kabupaten\s+/i, '').toUpperCase(), x, y };
      });
      return { ...panel, paths, labels };
    });
  }, [geojson, kabKey, kecKey, layoutMode, width, height]);

  if (!geojson?.features?.length) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center text-center p-6 border-2 border-dashed border-white/25 rounded-2xl bg-white/5 text-white/80">
        <p className="text-sm font-bold">Belum Ada File Peta SHP / GeoJSON</p>
        <p className="text-xs text-white/60 mt-1 max-w-sm">
          Unggah file SHP (.zip) atau GeoJSON batas kecamatan di Pengaturan Produk Nowcasting untuk menampilkan peta dan mewarnai wilayah otomatis.
        </p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-full block"
        preserveAspectRatio="xMidYMid meet"
      >
        {renderedPanels.map((panel) => (
          <g key={panel.id}>
            {panel.title && (
              <text
                x={panel.box.x + panel.box.w / 2}
                y={panel.box.y - 6}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="16"
                fontWeight="600"
                fontFamily="Segoe UI, Arial, sans-serif"
              >
                {panel.title}
              </text>
            )}
            {panel.hasBorder && (
              <rect
                x={panel.box.x}
                y={panel.box.y}
                width={panel.box.w}
                height={panel.box.h}
                fill="rgba(7, 26, 58, 0.28)"
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />
            )}
            {panel.paths.map((item) => {
              const key = `${normalizeRegionName(item.kab)}||${normalizeRegionName(item.kec)}`;
              let fill = COLORS.normal;
              if (peringatanSet?.has(key)) fill = COLORS.peringatan;
              else if (meluasSet?.has(key)) fill = COLORS.meluas;

              return (
                <path
                  key={`${panel.id}-${item.idx}`}
                  d={item.d}
                  fill={fill}
                  stroke="#1f2937"
                  strokeWidth="0.65"
                  className={interactive ? 'cursor-pointer hover:opacity-80 transition-opacity' : ''}
                  onMouseEnter={interactive ? () => setHovered({ kab: item.kab, kec: item.kec }) : undefined}
                  onMouseLeave={interactive ? () => setHovered(null) : undefined}
                  onClick={interactive && onFeatureClick ? () => onFeatureClick(item.kab, item.kec) : undefined}
                />
              );
            })}
            {panel.labels.map((lbl) => {
              const labelW = Math.max(44, lbl.kab.length * 5.6 + 10);
              return (
                <g key={`${panel.id}-lbl-${lbl.kab}`} pointerEvents="none">
                  <rect
                    x={lbl.x - labelW / 2}
                    y={lbl.y - 7}
                    width={labelW}
                    height={14}
                    rx={3}
                    fill="rgba(255,255,255,0.92)"
                    stroke="#334155"
                    strokeWidth="0.4"
                  />
                  <text
                    x={lbl.x}
                    y={lbl.y + 3}
                    textAnchor="middle"
                    fill="#0f172a"
                    fontSize="8.5"
                    fontWeight="800"
                    fontFamily="Segoe UI, Arial, sans-serif"
                  >
                    {lbl.kab}
                  </text>
                </g>
              );
            })}
          </g>
        ))}
      </svg>

      {interactive && hovered && (
        <div className="absolute top-2 left-2 px-2.5 py-1 rounded-lg bg-slate-900/90 text-white text-[11px] font-bold shadow pointer-events-none">
          {hovered.kab} — Kec. {hovered.kec}
        </div>
      )}
    </div>
  );
}
