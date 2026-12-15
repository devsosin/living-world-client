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

/**
 * Maps server ticks onto the local clock. Frames are sent at a steady `tickMs`, but arrive late by
 * a varying amount (network, event loop). Anchoring each frame to its own arrival time made the
 * timeline restart on every frame; here the anchor is the local time of tick 0, estimated from the
 * least-delayed arrivals, so the timeline is steady and jitter only moves the estimate a little.
 */
export class TickClock {
  private anchor: number | null = null;
  private lastTick = -Infinity;
  private floor = -Infinity;

  constructor(private readonly tickMs: number) {}

  /** Feed one arrived frame (ticks must grow; older ones are ignored). */
  push(tick: number, at: number): void {
    if (tick <= this.lastTick) return;
    this.lastTick = tick;
    const observed = at - tick * this.tickMs;
    if (this.anchor === null) this.anchor = observed;
    else this.anchor += (observed - this.anchor) * (observed < this.anchor ? SLEW_DOWN : SLEW_UP);
  }

  /**
   * The (fractional) tick to draw at local time `now`. Never goes backwards, so a correction of
   * the estimate can pause the picture for an instant but not rewind it. Null before any frame.
   */
  renderTick(now: number, delayTicks = RENDER_DELAY_TICKS): number | null {
    if (this.anchor === null || this.tickMs <= 0) return null;
    this.floor = Math.max(this.floor, (now - this.anchor) / this.tickMs - delayTicks);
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
