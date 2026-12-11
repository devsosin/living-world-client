/** Server world clock (single source of time; the client only displays it). */
export interface WorldClock {
  /** Game time in seconds since the calendar epoch, at `server_time_ms`. */
  game_time_s: number;
  /** Game seconds per real second (6 = 10 real seconds per game minute). */
  time_scale: number;
  /** Server wall-clock time (Unix ms) at which `game_time_s` was read. */
  server_time_ms: number;
}
