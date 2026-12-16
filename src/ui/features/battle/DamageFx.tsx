import { EFFECT_WINDOW_MS, type DamagePop, type PopKind } from '@/domain/battle';

/** How far the number rises over its life, in map units. */
const RISE = 1.6;

const STYLE: Record<PopKind, { size: number; weight: 'normal' | 'bold'; className: string }> = {
  hit: { size: 0.8, weight: 'bold', className: 'fill-rose-300' },
  crit: { size: 1, weight: 'bold', className: 'fill-amber-300' },
  miss: { size: 0.7, weight: 'normal', className: 'fill-neutral-300' },
  heal: { size: 0.8, weight: 'bold', className: 'fill-emerald-300' },
  skill: { size: 0.9, weight: 'bold', className: 'fill-sky-300' },
};

/**
 * Floating combat text: the server's damage (or a miss) over the target, risen and faded out.
 * Drawn from `attacked` events; it decides nothing. A crit and a miss carry a word, not only a colour.
 */
export function DamageFx({ pop, at }: { pop: DamagePop; at: readonly [number, number] }) {
  const k = Math.min(1, pop.elapsedMs / EFFECT_WINDOW_MS);
  const s = STYLE[pop.kind];
  return (
    <text
      data-testid="damage-fx"
      data-kind={pop.kind}
      role="presentation"
      x={at[0] + pop.dx}
      y={at[1] - 1.6 - RISE * k}
      textAnchor="middle"
      fontSize={s.size}
      fontWeight={s.weight}
      paintOrder="stroke"
      stroke="#0a0a0a"
      strokeWidth={0.22}
      opacity={1 - k * k}
      pointerEvents="none"
      className={s.className}
    >
      {pop.text}
    </text>
  );
}
