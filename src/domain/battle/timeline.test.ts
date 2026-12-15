import { sampleFrames, TickClock, type TimedFrame } from './timeline';
import type { BattleFrame } from './types';

const TICK_MS = 200;
const frame = (tick: number): BattleFrame => ({
  battle_id: 1,
  tick,
  events: [],
  units: [{ id: 1, pos: [tick, 0], hp: 10, mp: 0, cd: [], state: 'moving' }],
});
const timed = (...ticks: number[]): TimedFrame[] =>
  ticks.map((t) => ({ frame: frame(t), at: t * TICK_MS }));

describe('sampleFrames', () => {
  it('blends the two frames around a fractional tick', () => {
    const s = sampleFrames(timed(1, 2, 3), 2.25)!;
    expect([s.previous?.tick, s.current.tick, s.t]).toEqual([2, 3, 0.25]);
  });

  it('bridges skipped ticks by tick number', () => {
    const s = sampleFrames(timed(1, 5), 2)!;
    expect([s.previous?.tick, s.current.tick, s.t]).toEqual([1, 5, 0.25]);
  });

  it('holds the newest frame instead of extrapolating, and the oldest before the buffer', () => {
    const late = sampleFrames(timed(1, 2), 9)!;
    expect([late.previous?.tick, late.current.tick, late.t]).toEqual([1, 2, 1]);
    const early = sampleFrames(timed(4, 5), 2)!;
    expect([early.previous, early.current.tick, early.t]).toEqual([null, 4, 1]);
    expect(sampleFrames([], 1)).toBeNull();
  });
});

describe('TickClock', () => {
  /** Position of unit 1 (x = tick) at local time `now`, as the view would draw it. */
  function drawnX(clock: TickClock, frames: TimedFrame[], now: number): number {
    const tick = clock.renderTick(now)!;
    const s = sampleFrames(frames, tick)!;
    const from = s.previous?.units[0]!.pos[0] ?? s.current.units[0]!.pos[0];
    const to = s.current.units[0]!.pos[0];
    return from + (to - from) * s.t;
  }

  it('moves steadily although frames arrive with jitter', () => {
    const jitter = [0, 60, 5, 90, 0, 40, 70, 10, 0, 55, 30, 80];
    const clock = new TickClock(TICK_MS);
    const frames: TimedFrame[] = [];
    const xs: number[] = [];
    // Frame n is sent at n * 200 ms and arrives `jitter[n]` ms late. Draw every ~16 ms.
    for (let now = 0; now < 11 * TICK_MS + 100; now += 16) {
      jitter.forEach((j, n) => {
        const at = n * TICK_MS + j;
        if (at > now - 16 && at <= now) {
          frames.push({ frame: frame(n), at });
          clock.push(n, at);
        }
      });
      if (frames.length >= 2) xs.push(drawnX(clock, frames, now));
    }
    const steps = xs.slice(1).map((x, i) => x - xs[i]!);
    // Never rewinds; the per-frame step stays close to 16/200 ticks (no jumps larger than 0.1).
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...steps)).toBeLessThan(0.1);
  });

  it('never goes backwards when the estimate is corrected upwards', () => {
    const clock = new TickClock(TICK_MS);
    clock.push(1, 200);
    const a = clock.renderTick(1000)!;
    clock.push(2, 2000); // a very late frame raises the anchor
    expect(clock.renderTick(1001)!).toBeGreaterThanOrEqual(a);
  });

  it('has no tick before the first frame, and ignores older frames', () => {
    const clock = new TickClock(TICK_MS);
    expect(clock.renderTick(10)).toBeNull();
    clock.push(5, 1000);
    clock.push(3, 5000);
    expect(clock.renderTick(1000)).toBeCloseTo(3.5, 5);
  });
});
