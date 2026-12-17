import type { BattleStartInfo, Tick } from './types';

/**
 * Width of the flee zone along the map edge, in battle-map units: 1.5 since `RULE_VERSION` 16
 * (design/05, D-134: fleeing happens only on touching the edge band). Used when the battle start
 * does not carry `flee_zone_width`; the server decides when a flee succeeds, the view only draws it.
 */
export const FLEE_ZONE_WIDTH = 1.5;

/** The band to draw: the server's value when it sends one, else the default. */
export function fleeZoneWidth(start: Pick<BattleStartInfo, 'flee_zone_width'>): number {
  return start.flee_zone_width ?? FLEE_ZONE_WIDTH;
}

/** Ticks left before the tick cap, never negative. */
export function remainingTicks(start: BattleStartInfo, tick: Tick): number {
  return Math.max(0, start.max_ticks - tick);
}

/** Seconds left before the tick cap at the server's tick period. */
export function remainingSeconds(start: BattleStartInfo, tick: Tick): number {
  return (remainingTicks(start, tick) * start.tick_ms) / 1000;
}
