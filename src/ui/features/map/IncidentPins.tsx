import type { KeyboardEvent } from 'react';
import type { IncidentPin } from '@/domain/territoryView';
import { Fixed } from './Fixed';

/** One screen-sized "!" flag per open event; tap → the matching card in 세계 소식 (the map itself changes nothing). */
export function IncidentPins({
  pins,
  onSelect,
}: {
  pins: IncidentPin[];
  onSelect: (id: string) => void;
}) {
  return (
    <>
      {pins.map((p) => {
        const onKey = (e: KeyboardEvent) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(p.id);
          }
        };
        return (
          <g
            key={p.id}
            data-testid={`incident-${p.id}`}
            transform={`translate(${p.point.x} ${p.point.y})`}
            role="button"
            tabIndex={0}
            aria-label={`${p.active ? '진행 중 사건' : '예고된 사건'} 표시 — ${p.title}, ${p.regionName}. 세계 소식에서 보기`}
            className="cursor-pointer outline-none focus-visible:[&>g>.ring]:stroke-white"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(p.id);
            }}
            onKeyDown={onKey}
          >
            <Fixed>
              <circle
                r={7}
                className="ring fill-transparent stroke-transparent"
                strokeWidth={0.8}
              />
              <polygon
                points="0,-5.5 5.2,4 -5.2,4"
                strokeWidth={0.8}
                strokeLinejoin="round"
                strokeDasharray={p.active ? undefined : '1.6 1.2'}
                className={`stroke-neutral-950 ${p.active ? 'fill-amber-400' : 'fill-neutral-300'}`}
              />
              <text
                y={2.8}
                textAnchor="middle"
                fontSize={6}
                fontWeight={700}
                className="fill-neutral-950"
                pointerEvents="none"
              >
                !
              </text>
            </Fixed>
          </g>
        );
      })}
    </>
  );
}
