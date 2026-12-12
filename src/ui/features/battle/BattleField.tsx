import type { BattleFieldView } from './fieldView';
import { UnitGlyph } from './UnitGlyph';

const PAD = 1;

/** SVG renderer of a `BattleFieldView`: map rectangle, flee zone, units, tame feedback. */
export function BattleField({ view, className }: { view: BattleFieldView; className?: string }) {
  const { width, height, fleeZoneWidth: z } = view;
  return (
    <svg
      role="img"
      aria-label={`전투 필드 ${width}×${height}. 유닛 ${view.units.length}`}
      viewBox={`${-PAD} ${-PAD} ${width + PAD * 2} ${height + PAD * 2}`}
      preserveAspectRatio="xMidYMid meet"
      className={`block h-full w-full ${className ?? ''}`}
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
