import type { WorldClock } from './clock';
import type { GameSeconds } from './types';

/**
 * Game time now, extrapolated from a snapshot clock. `receivedAtMs` is the local time the snapshot
 * arrived, so server/client wall-clock skew does not matter. Display only; the server decides outcomes.
 */
export function estimateGameSeconds(
  clock: WorldClock,
  receivedAtMs: number,
  nowMs: number,
): GameSeconds {
  const elapsedMs = Math.max(0, nowMs - receivedAtMs);
  return clock.game_time_seconds + (elapsedMs / 1000) * clock.time_scale;
}
