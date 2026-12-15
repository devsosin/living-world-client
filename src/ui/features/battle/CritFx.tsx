import { EFFECT_WINDOW_MS, type CritPop } from '@/domain/battle';

/** How far the number rises over its life, in map units. */
const RISE = 1.6;

/**
 * A critical hit's damage, floated up from its target and faded out. Drawn from the server's
 * `attacked.critical`; it decides nothing. The word is printed with the number, not colour alone.
 */
export function CritFx({ pop, at }: { pop: CritPop; at: readonly [number, number] }) {
  const k = Math.min(1, pop.elapsedMs / EFFECT_WINDOW_MS);
  return (
    <text
      data-testid="crit-fx"
      role="presentation"
      x={at[0]}
      y={at[1] - 1.6 - RISE * k}
      textAnchor="middle"
      fontSize={0.95}
      fontWeight="bold"
      paintOrder="stroke"
      stroke="#0a0a0a"
      strokeWidth={0.22}
      opacity={1 - k * k}
      pointerEvents="none"
      className="fill-amber-300"
    >
      ✦ 치명타 {pop.damage}!
    </text>
  );
}
