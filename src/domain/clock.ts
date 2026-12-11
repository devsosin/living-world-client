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

const SECONDS_PER_DAY = 86_400;
/** Design default (open-questions 54): a 365-day year, year 1 starts at game second 0. */
const SECONDS_PER_YEAR = 365 * SECONDS_PER_DAY;

/** Game time now: the snapshot's reading plus real time elapsed since `server_time_ms` times the scale. */
export function currentGameSeconds(clock: WorldClock, nowMs: number): GameSeconds {
  const elapsedMs = Math.max(0, nowMs - clock.server_time_ms);
  return clock.game_time_seconds + Math.floor((elapsedMs / 1000) * clock.time_scale);
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** "제국력 3년 08시 40분 05초" (DOC-6). Display only; the server clock is the authority. */
export function formatImperialTime(seconds: GameSeconds): string {
  const total = Math.max(0, Math.floor(seconds));
  const year = Math.floor(total / SECONDS_PER_YEAR) + 1;
  const inDay = total % SECONDS_PER_DAY;
  const hour = Math.floor(inDay / 3600);
  const minute = Math.floor((inDay % 3600) / 60);
  return `제국력 ${year}년 ${pad2(hour)}시 ${pad2(minute)}분 ${pad2(inDay % 60)}초`;
}
