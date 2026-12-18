import type { PartyPin } from '@/domain/partyView';
import { Fixed } from './Fixed';

/** Other party members (D-191: exact positions for party members only): a ring with the name's first letter; grey when offline. */
export function PartyPins({ pins }: { pins: PartyPin[] }) {
  return (
    <>
      {pins.map((p) => (
        <g
          key={p.id}
          data-testid={`party-pin-${p.id}`}
          transform={`translate(${p.point.x} ${p.point.y})`}
          role="img"
          aria-label={`파티원 ${p.name}${p.online ? '' : ' (오프라인)'}`}
          pointerEvents="none"
        >
          <Fixed>
            <circle
              r={5}
              strokeWidth={1}
              className={
                p.online ? 'fill-sky-500 stroke-neutral-950' : 'fill-neutral-600 stroke-neutral-950'
              }
            />
            <text
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={6}
              className="fill-white"
            >
              {p.name.slice(0, 1)}
            </text>
          </Fixed>
        </g>
      ))}
    </>
  );
}
