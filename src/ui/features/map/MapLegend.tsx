import { NodeGlyph } from './MapSvg';
import { TERRAIN_ORDER, TERRAIN_STYLE } from './terrainStyle';
import { SHAPE_LABEL, type NodeShape } from './mapView';

const ENTRIES: [NodeShape, string][] = [
  ['stronghold', 'fill-sky-400'],
  ['explore', 'fill-emerald-400'],
  ['contested', 'fill-rose-500'],
];

export function MapLegend({ terrain }: { terrain: boolean }) {
  return (
    <ul aria-label="범례" className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-neutral-300">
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
