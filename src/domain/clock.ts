import type { GameSeconds } from './types';

/** Server world clock (single source of time; the client only displays it). */
export interface WorldClock {
  /** Game time at `server_time_ms`. */
  game_time_seconds: GameSeconds;
  /** Game seconds per real second (6 = 10 real seconds per game minute). */
  time_scale: number;
  /** Server wall-clock time (Unix ms) at which `game_time_seconds` was read. */
  server_time_ms: number;
}
