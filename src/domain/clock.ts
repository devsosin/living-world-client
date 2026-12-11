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

/*
 * Calendar constants mirror the server domain exactly:
 * server `crates/domain/src/time/constants.rs` and `calendar.rs` (open-questions 54 default).
 * Change them there first.
 */
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
/** 12 months x 30 days. */
const DAYS_PER_YEAR = 360;
/** The imperial year that game second 0 falls in. */
const EPOCH_YEAR = 1;

const SECONDS_PER_HOUR = SECONDS_PER_MINUTE * MINUTES_PER_HOUR;
const SECONDS_PER_DAY = SECONDS_PER_HOUR * HOURS_PER_DAY;

/** Game time now: the snapshot's reading plus real time elapsed since `server_time_ms` times the scale. */
export function currentGameSeconds(clock: WorldClock, nowMs: number): GameSeconds {
  const elapsedMs = Math.max(0, nowMs - clock.server_time_ms);
  return clock.game_time_seconds + Math.floor((elapsedMs / 1000) * clock.time_scale);
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** "제국력 3년 2일차 08시 40분 05초" (server `CalendarTime` Display). `day` is 1-360, not padded. */
export function formatImperialTime(seconds: GameSeconds): string {
  const total = Math.max(0, Math.floor(seconds));
  const days = Math.floor(total / SECONDS_PER_DAY);
  const inDay = total % SECONDS_PER_DAY;
  const year = EPOCH_YEAR + Math.floor(days / DAYS_PER_YEAR);
  const day = (days % DAYS_PER_YEAR) + 1;
  const hour = Math.floor(inDay / SECONDS_PER_HOUR);
  const minute = Math.floor((inDay % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const second = inDay % SECONDS_PER_MINUTE;
  return `제국력 ${year}년 ${day}일차 ${pad2(hour)}시 ${pad2(minute)}분 ${pad2(second)}초`;
}
