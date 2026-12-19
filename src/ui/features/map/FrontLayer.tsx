import type { KeyboardEvent } from 'react';
import type { FrontMarker } from '@/domain/warFront';
import { slotsLabel } from '@/domain/warFront';
import { AtlasSvgIcon } from '@/ui/common/AtlasSvgIcon';
import { useHasIcon } from '@/ui/hooks/useHasIcon';
import { Fixed } from './Fixed';

/** Screen size (map units at zoom 1) of a front marker icon. */
const ICON = 10;
/** The front marker glides between phase reports instead of jumping. */
const GLIDE = 'transform 1.4s ease-in-out';

/** A marker icon from the `ui` atlas, or `fallback` when the manifest has none (tests, a missing asset). */
function Marker({
  name,
  x = 0,
  y = 0,
  size = ICON,
  fallback,
}: {
  name: string;
  x?: number;
  y?: number;
  size?: number;
  fallback: React.ReactNode;
}) {
  const has = useHasIcon('ui', name);
  return has ? (
    <AtlasSvgIcon group="ui" name={name} x={x - size / 2} y={y - size / 2} size={size} />
  ) : (
    <g transform={`translate(${x} ${y})`}>{fallback}</g>
  );
}

const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});

/**
 * The border wars' front layer (design/40 3.2): the line from the attacker's entry to the defended
 * stronghold (attacker part red, defender part blue), an arrow for the push, the stronghold flag and the
 * skirmish marker at the front point. Tap the skirmish marker to open the war's card. Display only.
 */
export function FrontLayer({
  fronts,
  selected,
  onSelect,
}: {
  fronts: FrontMarker[];
  selected: string | null;
  onSelect: (eventId: string) => void;
}) {
  return (
    <>
      {fronts.map((f) => {
        const on = f.eventId === selected;
        const arrowAt = mid(f.entry, f.point);
        const onKey = (e: KeyboardEvent) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(f.eventId);
          }
        };
        return (
          <g key={f.eventId} data-testid={`front-${f.eventId}`} data-slots={f.slotsLeft}>
            <g pointerEvents="none" aria-hidden="true">
              <line
                x1={f.entry.x}
                y1={f.entry.y}
                x2={f.point.x}
                y2={f.point.y}
                vectorEffect="non-scaling-stroke"
                strokeWidth={3}
                strokeDasharray="6 4"
                className="stroke-rose-400"
              />
              <line
                x1={f.point.x}
                y1={f.point.y}
                x2={f.stronghold.x}
                y2={f.stronghold.y}
                vectorEffect="non-scaling-stroke"
                strokeWidth={3}
                strokeDasharray="6 4"
                className="stroke-sky-400"
              />
              {on && (
                <circle
                  cx={f.point.x}
                  cy={f.point.y}
                  r={f.rangeKm}
                  vectorEffect="non-scaling-stroke"
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                  className="fill-rose-500/15 stroke-white"
                />
              )}
              <g transform={`translate(${f.entry.x} ${f.entry.y})`}>
                <Fixed>
                  <Marker
                    name="marker_war_front"
                    fallback={<rect x={-3} y={-3} width={6} height={6} className="fill-rose-400" />}
                  />
                </Fixed>
              </g>
              <g transform={`translate(${arrowAt.x} ${arrowAt.y})`}>
                <Fixed>
                  <g transform={`rotate(${f.headingDeg})`}>
                    <Marker
                      name="marker_war_arrow"
                      size={7}
                      fallback={<polygon points="-3,-3 3,0 -3,3" className="fill-rose-400" />}
                    />
                  </g>
                </Fixed>
              </g>
              <g transform={`translate(${f.stronghold.x} ${f.stronghold.y})`}>
                <Fixed>
                  <Marker
                    name="marker_garrison_flag"
                    x={7}
                    y={-7}
                    size={8}
                    fallback={<rect x={-2} y={-2} width={4} height={4} className="fill-sky-400" />}
                  />
                </Fixed>
              </g>
            </g>
            <g
              data-testid={`front-point-${f.eventId}`}
              style={{ transform: `translate(${f.point.x}px, ${f.point.y}px)`, transition: GLIDE }}
              className="cursor-pointer outline-none motion-reduce:transition-none"
              role="button"
              tabIndex={0}
              aria-label={`${f.regionName} 국경전 ${f.attackerName} 대 ${f.defenderName}, ${f.phase}단계, ${slotsLabel(f.slotsLeft)}. 전황 보기`}
              aria-pressed={on}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(f.eventId);
              }}
              onKeyDown={onKey}
            >
              <Fixed>
                <circle
                  r={8}
                  strokeWidth={0.8}
                  className={`fill-neutral-950/40 ${on ? 'stroke-white' : 'stroke-transparent'}`}
                />
                <Marker
                  name="marker_skirmish"
                  size={12}
                  fallback={<circle r={4} className="fill-rose-500 stroke-neutral-950" />}
                />
                <g transform="translate(6 -6)">
                  <circle
                    r={3.4}
                    strokeWidth={0.6}
                    className={`stroke-neutral-950 ${f.slotsLeft > 0 ? 'fill-amber-300' : 'fill-neutral-400'}`}
                  />
                  <text
                    y={1.8}
                    textAnchor="middle"
                    fontSize={5}
                    fontWeight={700}
                    className="fill-neutral-950"
                    pointerEvents="none"
                  >
                    {f.slotsLeft}
                  </text>
                </g>
              </Fixed>
            </g>
          </g>
        );
      })}
    </>
  );
}
