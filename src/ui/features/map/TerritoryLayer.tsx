import type { TerritoryShade } from '@/domain/territoryView';
import { styleOf } from './territoryStyle';

const HATCH_ID = 'contested-hatch';

/** Controller tint per region; a contested region also gets a diagonal hatch and a dashed outline. */
export function TerritoryLayer({ shades }: { shades: TerritoryShade[] }) {
  if (shades.length === 0) return null;
  return (
    <g data-testid="territory" pointerEvents="none">
      <defs>
        <pattern
          id={HATCH_ID}
          width="3"
          height="3"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <line x1="0" y1="0" x2="0" y2="3" className="stroke-white" strokeWidth="0.7" />
        </pattern>
      </defs>
      {shades.map((s) => {
        const style = styleOf(s.slot);
        return (
          <g
            key={s.regionId}
            data-testid={`territory-${s.regionId}`}
            data-controller={s.controller}
            data-contested={s.contested}
          >
            {s.rects.map((r, i) => (
              <rect
                key={i}
                x={r.x}
                y={r.y}
                width={r.width}
                height={r.height}
                fillOpacity={0.3}
                className={style.fill}
              />
            ))}
            {s.contested &&
              s.rects.map((r, i) => (
                <rect
                  key={`h${i}`}
                  x={r.x}
                  y={r.y}
                  width={r.width}
                  height={r.height}
                  fill={`url(#${HATCH_ID})`}
                  fillOpacity={0.5}
                  vectorEffect="non-scaling-stroke"
                  strokeDasharray="5 3"
                  strokeWidth={2}
                  className={style.stroke}
                />
              ))}
            {!s.contested &&
              s.rects.map((r, i) => (
                <rect
                  key={`o${i}`}
                  x={r.x}
                  y={r.y}
                  width={r.width}
                  height={r.height}
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                  strokeWidth={1.5}
                  className={style.stroke}
                />
              ))}
          </g>
        );
      })}
    </g>
  );
}
