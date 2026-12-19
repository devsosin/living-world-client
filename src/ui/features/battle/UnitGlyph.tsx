import { memo } from 'react';
import { pickCell, pickOverlayCell } from '@/domain/battle';
import { RARITY_STROKE } from '@/domain/variant';
import type { UnitMarker } from './fieldView';
import { spriteTop, type SpriteDraw } from './spriteDraw';
import { UnitSprite } from './UnitSprite';

const R = 0.65;
const BAR_W = 2.2;
const BAR_H = 0.3;

/** Allies are circles, enemies triangles, so the side is readable without colour. */
function Body({ unit }: { unit: UnitMarker }) {
  const fill = unit.side === 'allied' ? 'fill-sky-400' : 'fill-rose-500';
  const stroke = unit.casting ? 'stroke-amber-300' : 'stroke-neutral-950';
  const cls = `${fill} ${stroke}`;
  if (unit.side === 'allied') return <circle r={R} strokeWidth={0.15} className={cls} />;
  const d = R * 1.25;
  return (
    <polygon
      points={`0,${-d} ${d},${d * 0.8} ${-d},${d * 0.8}`}
      strokeWidth={0.15}
      className={cls}
    />
  );
}

/** One unit: body, player highlight, casting ring, cooldown pip, HP bar and name. */
interface GlyphProps {
  unit: UnitMarker;
  /** Display-only shift that keeps the drawing inside the field (the unit's real position is `unit.pos`). */
  nudge?: readonly [number, number];
  /** Label baseline offset and size in map units, from `layoutLabels`. */
  label: { dx: number; dy: number; fontSize: number; scale: number; visible: boolean };
  onHover?: (id: number | null) => void;
  /** A tap/click on the unit (touch has no hover). It does not reach the field, so it never orders a move. */
  onSelect?: (id: number) => void;
  /** Sprite sheet of this unit; without it the glyph shape is drawn. */
  sprite?: SpriteDraw | null;
}

function UnitGlyphView({ unit, nudge, label, onHover, onSelect, sprite }: GlyphProps) {
  const [x, y] = unit.pos;
  const onCooldown = unit.cooldowns.length > 0;
  return (
    <g
      transform={`translate(${x + (nudge?.[0] ?? 0)} ${y + (nudge?.[1] ?? 0)})`}
      opacity={unit.defeated ? 0.4 : unit.fleeing ? 0.75 : 1}
      data-testid={`unit-${unit.id}`}
      data-side={unit.side}
      data-x={x.toFixed(2)}
      data-y={y.toFixed(2)}
      data-state={unit.state}
      onPointerEnter={() => onHover?.(unit.id)}
      onPointerLeave={() => onHover?.(null)}
      onClick={
        onSelect
          ? (e) => {
              e.stopPropagation();
              onSelect(unit.id);
            }
          : undefined
      }
    >
      <title>{unit.description}</title>
      {onSelect && (
        // A finger is wider than a sprite: an invisible disc makes the unit easy to hit.
        <circle data-testid={`unit-hit-${unit.id}`} r={1.4 * label.scale} fill="transparent" />
      )}
      {sprite && <UnitSprite unit={unit} draw={sprite} />}
      <g transform={`scale(${label.scale})`}>
        {unit.isPlayer && (
          <circle r={R * 1.7} fill="none" strokeWidth={0.12} className="stroke-amber-300" />
        )}
        {unit.partner && (
          <circle
            data-testid="partner-ring"
            r={R * 1.7}
            fill="none"
            strokeWidth={0.12}
            className="stroke-teal-300"
          />
        )}
        {unit.variant?.rarity && (
          <circle
            data-testid="rarity-ring"
            r={R * 1.45}
            fill="none"
            strokeWidth={0.14}
            className={RARITY_STROKE[unit.variant.rarity]}
          />
        )}
        {unit.casting && (
          <circle
            r={R * 1.35}
            fill="none"
            strokeWidth={0.12}
            strokeDasharray="0.3 0.25"
            className="stroke-amber-300 motion-safe:animate-pulse"
          />
        )}
        {!sprite && <Body unit={unit} />}
        {unit.fleeing && (
          <circle
            r={R * 1.35}
            fill="none"
            strokeWidth={0.12}
            strokeDasharray="0.2 0.2"
            className="stroke-orange-300"
          />
        )}
        {!sprite && unit.defeated && (
          <text textAnchor="middle" y={0.25} fontSize={0.9} className="fill-white">
            ✕
          </text>
        )}
        {!unit.defeated && (
          <g
            transform={`translate(${-BAR_W / 2} ${(sprite ? -spriteTop(sprite) / label.scale : -R * 1.7) - 0.55})`}
          >
            <rect width={BAR_W} height={BAR_H} className="fill-neutral-800" />
            <rect
              width={BAR_W * unit.hpRatio}
              height={BAR_H}
              className={unit.hpRatio <= 0.3 ? 'fill-rose-400' : 'fill-emerald-400'}
            />
            <rect
              width={BAR_W}
              height={BAR_H}
              fill="none"
              strokeWidth={0.05}
              className="stroke-neutral-300"
            />
          </g>
        )}
      </g>
      {label.visible && (
        <text
          textAnchor="middle"
          x={label.dx}
          y={label.dy}
          fontSize={label.fontSize}
          data-testid="unit-label"
          pointerEvents="none"
          className={unit.partner ? 'fill-teal-200' : 'fill-neutral-100'}
          paintOrder="stroke"
          strokeWidth={label.fontSize * 0.24}
          stroke="#0a0a0a"
        >
          {unit.variant?.mark ? `${unit.variant.mark} ` : ''}
          {unit.level !== undefined ? `Lv${unit.level} ` : ''}
          {unit.label}
          {unit.casting ? ' ✦' : ''}
          {onCooldown && !unit.casting ? ` ⏱${unit.cooldownTicks}` : ''}
          {unit.fleeing ? ' 도주 중 ➜' : ''}
        </text>
      )}
    </g>
  );
}

/** The animation cell a unit's sprite shows now: while it stays the same, the sprite needs no redraw. */
const cellKey = ({ unit, sprite }: GlyphProps): string => {
  if (!sprite) return '';
  const cell = pickCell(sprite.sheet, unit.animation ?? { state: unit.state, sinceMs: 0 });
  const w = sprite.weapon
    ? pickOverlayCell(sprite.weapon, unit.animation ?? { state: unit.state, sinceMs: 0 })
    : null;
  return cell
    ? `${cell.name}:${cell.col}:${cell.row}${w ? `|${w.name}:${w.col}:${w.row}` : ''}`
    : '';
};

function sameGlyph(a: GlyphProps, b: GlyphProps): boolean {
  const [u, v] = [a.unit, b.unit];
  return (
    u.id === v.id &&
    u.pos[0] === v.pos[0] &&
    u.pos[1] === v.pos[1] &&
    u.hpRatio === v.hpRatio &&
    (a.nudge?.[0] ?? 0) === (b.nudge?.[0] ?? 0) &&
    (a.nudge?.[1] ?? 0) === (b.nudge?.[1] ?? 0) &&
    u.state === v.state &&
    u.casting === v.casting &&
    u.fleeing === v.fleeing &&
    u.defeated === v.defeated &&
    u.isPlayer === v.isPlayer &&
    u.partner === v.partner &&
    u.cooldownTicks === v.cooldownTicks &&
    u.variant?.rarity === v.variant?.rarity &&
    u.description === v.description &&
    a.onHover === b.onHover &&
    a.onSelect === b.onSelect &&
    a.label.dx === b.label.dx &&
    a.label.dy === b.label.dy &&
    a.label.scale === b.label.scale &&
    a.label.fontSize === b.label.fontSize &&
    a.label.visible === b.label.visible &&
    a.sprite?.sheet === b.sprite?.sheet &&
    a.sprite?.weapon === b.sprite?.weapon &&
    a.sprite?.unitsPerArtPx === b.sprite?.unitsPerArtPx &&
    cellKey(a) === cellKey(b)
  );
}

/** Memoised: of 20+ units only those that moved or changed look re-render each display frame. */
export const UnitGlyph = memo(UnitGlyphView, sameGlyph);
