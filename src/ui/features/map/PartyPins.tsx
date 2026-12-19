import { ratio } from '@/domain/characterView';
import type { PartyPin } from '@/domain/partyView';
import { Fixed } from './Fixed';

const BAR_WIDTH = 16;

/**
 * Other party members (D-191: exact positions and HP for party members only): a ring with the name's first letter,
 * the name and a thin HP bar under it; grey when offline.
 */
export function PartyPins({ pins }: { pins: PartyPin[] }) {
  return (
    <>
      {pins.map((p) => (
        <g
          key={p.id}
          data-testid={`party-pin-${p.id}`}
          transform={`translate(${p.point.x} ${p.point.y})`}
          role="img"
          aria-label={`파티원 ${p.name}, HP ${p.hp}/${p.max_hp}${p.online ? '' : ' (오프라인)'}`}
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
            <text
              y={14}
              textAnchor="middle"
              fontSize={5}
              strokeWidth={1.5}
              paintOrder="stroke"
              className="fill-white stroke-neutral-950"
            >
              {p.name}
            </text>
            <rect
              x={-BAR_WIDTH / 2}
              y={17}
              width={BAR_WIDTH}
              height={2}
              className="fill-neutral-800 stroke-neutral-950"
              strokeWidth={0.4}
            />
            <rect
              data-testid={`party-pin-hp-${p.id}`}
              x={-BAR_WIDTH / 2}
              y={17}
              width={BAR_WIDTH * ratio(p.hp, p.max_hp)}
              height={2}
              className={p.online ? 'fill-rose-500' : 'fill-neutral-500'}
            />
          </Fixed>
        </g>
      ))}
    </>
  );
}
