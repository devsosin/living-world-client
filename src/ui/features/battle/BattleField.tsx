import type { MouseEvent } from 'react';
import type { Vec2 } from '@/domain/battle';
import type { BattleFieldView } from './fieldView';
import { UnitGlyph } from './UnitGlyph';

import { pointToMap } from './pointToMap';

const PAD = 1;

/** SVG renderer of a `BattleFieldView`: map rectangle, flee zone, units, tame feedback. */
interface Props {
  view: BattleFieldView;
  className?: string;
  /** Where the player ordered a manual move (shown until arrival or "자동"). */
  moveTarget?: Vec2 | null;
  /** A tap/click on the field, in map units. Omit to make the field read-only. */
  onMoveTo?: (to: Vec2) => void;
}

export function BattleField({ view, className, moveTarget, onMoveTo }: Props) {
  const { width, height, fleeZoneWidth: z } = view;
  const onClick = (e: MouseEvent<SVGSVGElement>) => {
    if (!onMoveTo) return;
    const to = pointToMap(e.currentTarget.getBoundingClientRect(), view, PAD, e.clientX, e.clientY);
    if (to) onMoveTo(to);
  };
  return (
    <svg
      role="img"
      aria-label={`전투 필드 ${width}×${height}. 유닛 ${view.units.length}`}
      viewBox={`${-PAD} ${-PAD} ${width + PAD * 2} ${height + PAD * 2}`}
      preserveAspectRatio="xMidYMid meet"
      onClick={onClick}
      className={`block h-full w-full touch-manipulation ${onMoveTo ? 'cursor-crosshair' : ''} ${className ?? ''}`}
    >
      <rect
        width={width}
        height={height}
        className="fill-neutral-900 stroke-neutral-500"
        strokeWidth={0.08}
      />
      {/* Flee zone: the band along the edge, hatched outline so it is not colour-only. */}
      <path
        data-testid="flee-zone"
        fillRule="evenodd"
        d={`M0 0H${width}V${height}H0Z M${z} ${z}V${height - z}H${width - z}V${z}Z`}
        className="fill-amber-400/15"
      />
      <rect
        x={z}
        y={z}
        width={width - z * 2}
        height={height - z * 2}
        fill="none"
        strokeWidth={0.07}
        strokeDasharray="0.4 0.3"
        className="stroke-amber-300/70"
      />
      <text
        x={width / 2}
        y={z * 0.7}
        textAnchor="middle"
        fontSize={0.7}
        className="fill-amber-200/80"
      >
        도주 구역
      </text>
      {moveTarget && (
        <g data-testid="move-target" transform={`translate(${moveTarget[0]} ${moveTarget[1]})`}>
          <circle r={0.7} fill="none" strokeWidth={0.12} className="stroke-sky-300" />
          <path d="M-0.4 0H0.4M0 -0.4V0.4" strokeWidth={0.12} className="stroke-sky-300" />
        </g>
      )}
      {view.units.map((u) => (
        <UnitGlyph key={u.id} unit={u} />
      ))}
      {view.flash && (
        <text
          role="presentation"
          x={view.flash.pos[0]}
          y={view.flash.pos[1] - 2.4}
          textAnchor="middle"
          fontSize={1}
          fontWeight="bold"
          paintOrder="stroke"
          stroke="#0a0a0a"
          strokeWidth={0.22}
          className={view.flash.success ? 'fill-emerald-300' : 'fill-rose-300'}
        >
          {view.flash.success ? '✔ ' : '✘ '}
          {view.flash.text}
        </text>
      )}
    </svg>
  );
}
