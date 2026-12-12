import type { BattleStartInfo, Tick } from './types';

/**
 * Width of the flee zone along the map edge, in battle-map units (PHASE 0 hypothesis, docs
 * 05-combat). The server decides when a flee succeeds; the view only draws the zone.
 */
export const FLEE_ZONE_WIDTH = 1.5;

/** Ticks left before the tick cap, never negative. */
export function remainingTicks(start: BattleStartInfo, tick: Tick): number {
  return Math.max(0, start.max_ticks - tick);
}

/** Seconds left before the tick cap at the server's tick period. */
export function remainingSeconds(start: BattleStartInfo, tick: Tick): number {
  return (remainingTicks(start, tick) * start.tick_ms) / 1000;
}
