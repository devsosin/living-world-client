import type { BattleFrame } from './types';

/** A frame with the monotonic ms (`performance.now()`) at which it arrived. */
export interface TimedFrame {
  frame: BattleFrame;
  at: number;
}

/** How many ticks the picture trails the newest frame, so a late frame still finds its neighbour. */
export const RENDER_DELAY_TICKS = 1.5;
/** Frames kept for sampling; a few ticks are enough with a delay of under two. */
export const FRAME_BUFFER_SIZE = 12;

/** Slew rate of the clock estimate: down (a frame came earlier than we assumed) is quick, up is slow. */
const SLEW_DOWN = 0.25;
const SLEW_UP = 0.02;

/** Frames the arrival rate is measured over, and the least needed before it replaces the nominal `tickMs`. */
const PERIOD_WINDOW = 40;
const PERIOD_MIN_SAMPLES = 8;
/** Slew rate of the measured period (each frame moves the estimate this far toward the window's rate). */
const PERIOD_SLEW = 0.1;

/**
 * Maps server ticks onto the local clock. Frames are sent at a steady period, but arrive late by
 * a varying amount (network, event loop). Anchoring each frame to its own arrival time made the
 * timeline restart on every frame; here the anchor is the local time of the first tick, estimated from the
 * least-delayed arrivals, so the timeline is steady and jitter only moves the estimate a little.
 *
 * The server's real tick period is a little longer than `tick_ms` (the tick loop's own work and
 * sleep granularity: 202 ms for 200 ms on a real engine) and longer still in a big fight. Assuming
 * `tick_ms` made the arrivals drift later every tick; the anchor only follows a late drift slowly,
 * so the render clock crept ahead of the newest frame and the render delay ran out after about
 * 60 ticks (the clock's own time constant), after which every tick showed as a jump. The period is
 * therefore measured from the arrivals themselves (the rate over the last `PERIOD_WINDOW` frames).
 */
export class TickClock {
  private anchor: number | null = null;
  private base = 0;
  private lastTick = -Infinity;
  private floor = -Infinity;
  private period: number;
  private readonly recent: Array<[tick: number, at: number]> = [];

  constructor(private readonly tickMs: number) {
    this.period = tickMs;
  }

  /** Feed one arrived frame (ticks must grow; older ones are ignored). */
  push(tick: number, at: number): void {
    if (tick <= this.lastTick) return;
    this.lastTick = tick;
    this.measurePeriod(tick, at);
    const observed = at - (tick - this.base) * this.period;
    if (this.anchor === null) {
      this.base = tick;
      this.anchor = at;
    } else {
      this.anchor += (observed - this.anchor) * (observed < this.anchor ? SLEW_DOWN : SLEW_UP);
    }
  }

  /** The measured ms per tick (the nominal `tickMs` until enough frames arrived). */
  get periodMs(): number {
    return this.period;
  }

  private measurePeriod(tick: number, at: number): void {
    this.recent.push([tick, at]);
    if (this.recent.length > PERIOD_WINDOW) this.recent.shift();
    const n = this.recent.length;
    if (n < PERIOD_MIN_SAMPLES) return;
    // Rate between the mean of the older half and the mean of the newer half of the window.
    const half = Math.floor(n / 2);
    const mean = (rows: typeof this.recent) => [
      rows.reduce((t, r) => t + r[0], 0) / rows.length,
      rows.reduce((t, r) => t + r[1], 0) / rows.length,
    ];
    const [t0, a0] = mean(this.recent.slice(0, half)) as [number, number];
    const [t1, a1] = mean(this.recent.slice(n - half)) as [number, number];
    if (t1 <= t0) return;
    const rate = (a1 - a0) / (t1 - t0);
    // A measured period far from the nominal one is a stalled or bursting connection, not the server's rate.
    const clamped = Math.min(this.tickMs * 2, Math.max(this.tickMs * 0.5, rate));
    this.period += (clamped - this.period) * PERIOD_SLEW;
  }

  /**
   * The (fractional) tick to draw at local time `now`. Never goes backwards, so a correction of
   * the estimate can pause the picture for an instant but not rewind it. Null before any frame.
   */
  renderTick(now: number, delayTicks = RENDER_DELAY_TICKS): number | null {
    if (this.anchor === null || this.tickMs <= 0) return null;
    this.floor = Math.max(this.floor, this.base + (now - this.anchor) / this.period - delayTicks);
    return this.floor;
  }
}

/** What to draw: blend `previous → current` by `t`; HP/MP/state belong to `current`. */
export interface Sample {
  previous: BattleFrame | null;
  current: BattleFrame;
  t: number;
}

/**
 * The pair of buffered frames around `tick` and the progress between them (by tick number, so
 * skipped ticks are bridged). Before the first frame the first is shown still; past the newest
 * the newest is held (no extrapolation). Null for an empty buffer.
 */
export function sampleFrames(frames: readonly TimedFrame[], tick: number): Sample | null {
  const first = frames[0];
  if (!first) return null;
  if (tick <= first.frame.tick) return { previous: null, current: first.frame, t: 1 };
  const i = frames.findIndex((f) => f.frame.tick >= tick);
  if (i < 0) {
    const last = frames[frames.length - 1]!.frame;
    return { previous: frames.at(-2)?.frame ?? null, current: last, t: 1 };
  }
  const before = frames[i - 1]!.frame;
  const after = frames[i]!.frame;
  return { previous: before, current: after, t: (tick - before.tick) / (after.tick - before.tick) };
}
