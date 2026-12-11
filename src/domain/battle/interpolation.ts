import type { BattleFrame, FrameUnit, Vec2 } from './types';

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** `t` is clamped to [0, 1], so a late frame holds the last position instead of extrapolating. */
export function lerpPos(from: Vec2, to: Vec2, t: number): Vec2 {
  const k = Math.min(1, Math.max(0, t));
  return [lerp(from[0], to[0], k), lerp(from[1], to[1], k)];
}

/**
 * Units of `current` with positions blended from `previous` (matched by id). Units missing in
 * `previous` (first frame, resync) are not blended. HP/MP/state are always the server's.
 */
export function interpolateUnits(
  previous: BattleFrame | null,
  current: BattleFrame,
  t: number,
): FrameUnit[] {
  if (!previous) return current.units;
  const before = new Map(previous.units.map((u) => [u.id, u.pos]));
  return current.units.map((u) => {
    const from = before.get(u.id);
    return from ? { ...u, pos: lerpPos(from, u.pos, t) } : u;
  });
}

/** Progress (0..1) from `receivedAt` toward the next tick, for the view's animation frame. */
export function frameProgress(now: number, receivedAt: number, tickMs: number): number {
  return tickMs <= 0 ? 1 : Math.min(1, Math.max(0, (now - receivedAt) / tickMs));
}
