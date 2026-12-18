import { useState } from 'react';
import type { LegendFaction } from '@/domain/territoryView';
import { styleOf } from './territoryStyle';
import { NodeGlyph } from './MapSvg';
import { TERRAIN_ORDER, TERRAIN_STYLE } from './terrainStyle';
import { SHAPE_LABEL, type NodeShape } from './mapView';

const ENTRIES: [NodeShape, string][] = [
  ['stronghold', 'fill-sky-400'],
  ['explore', 'fill-emerald-400'],
  ['contested', 'fill-rose-500'],
];

interface Props {
  terrain: boolean;
  /** Controllers painted on the map (territory layer on). */
  factions: LegendFaction[];
  hasContested: boolean;
}

/** A small "범례" switch over the map; the legend itself opens as an overlay so the map keeps its height. */
export function MapLegend(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`min-h-8 pointer-coarse:min-h-11 rounded-full border bg-neutral-900/90 px-2.5 text-xs ${open ? 'border-amber-300 text-neutral-100' : 'border-neutral-600 text-neutral-300'}`}
      >
        범례
      </button>
      {open && <LegendList {...props} />}
    </>
  );
}

function LegendList({ terrain, factions, hasContested }: Props) {
  return (
    <ul
      aria-label="범례"
      className="flex max-h-48 w-full basis-full flex-wrap gap-x-3 gap-y-1 overflow-y-auto rounded border border-neutral-700 bg-neutral-900/90 p-1.5 text-xs text-neutral-300"
    >
      {ENTRIES.map(([shape, fill]) => (
        <li key={shape} className="flex items-center gap-1">
          <svg viewBox="-5 -5 10 10" width="12" height="12" aria-hidden="true">
            <NodeGlyph shape={shape} className={fill} />
          </svg>
          {SHAPE_LABEL[shape]}
        </li>
      ))}
      <li className="flex items-center gap-1">
        <svg viewBox="0 0 10 4" width="16" height="8" aria-hidden="true">
          <line
            x1="0"
            y1="2"
            x2="10"
            y2="2"
            strokeDasharray="2 1.4"
            className="stroke-neutral-400"
          />
        </svg>
        이동 경로
      </li>
      <li className="flex items-center gap-1">
        <span
          aria-hidden="true"
          className="inline-block size-2.5 rounded-full border-2 border-amber-300"
        />
        현재 위치
      </li>
      {factions.map((f) => (
        <li key={f.faction} className="flex items-center gap-1">
          <span
            aria-hidden="true"
            className={`inline-block size-2.5 rounded-sm opacity-70 ${styleOf(f.slot).swatch}`}
          />
          {f.name} 통제
        </li>
      ))}
      {hasContested && (
        <li className="flex items-center gap-1">
          <svg viewBox="0 0 10 10" width="12" height="12" aria-hidden="true">
            <rect
              x="0.5"
              y="0.5"
              width="9"
              height="9"
              fill="none"
              strokeDasharray="2 1.4"
              className="stroke-neutral-300"
            />
            <path d="M0 8 L8 0 M2 10 L10 2" className="stroke-neutral-300" />
          </svg>
          분쟁 중 (빗금)
        </li>
      )}
      {terrain &&
        TERRAIN_ORDER.map((t) => (
          <li key={t} className="flex items-center gap-1">
            <svg viewBox="0 0 10 10" width="12" height="12" aria-hidden="true">
              <rect width="10" height="10" className={TERRAIN_STYLE[t].fill} />
            </svg>
            {TERRAIN_STYLE[t].label}
          </li>
        ))}
    </ul>
  );
}
