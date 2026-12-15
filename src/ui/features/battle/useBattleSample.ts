import { useEffect, useRef, useState } from 'react';
import { sampleFrames, TickClock, type Sample, type TimedFrame } from '@/domain/battle';

/**
 * What to draw now, from the buffered server frames, updated every animation frame. The picture
 * trails the newest frame by a small delay, and time runs on the server's tick numbers (see
 * `TickClock`), so frame arrival jitter does not show as stutter. Outcomes are the server's: the
 * sample only chooses which two real frames to blend and how far. Null until a frame exists.
 * Without a sample yet the newest frame is shown. One instance per battle (the caller remounts on a new `battle_id`).
 */
/** The picture is redrawn at most this often (about 30 per second): twice the frame rate of a blend
 * that moves a unit a fraction of a pixel looks the same and costs the main thread twice as much. */
const MIN_REDRAW_MS = 30;

export function useBattleSample(frames: readonly TimedFrame[], tickMs: number): Sample | null {
  const latest = useRef(frames);
  useEffect(() => {
    latest.current = frames;
  }, [frames]);
  const [sample, setSample] = useState<Sample | null>(null);

  useEffect(() => {
    const clock = new TickClock(tickMs);
    let id = 0;
    let drawn = -Infinity;
    const loop = () => {
      id = requestAnimationFrame(loop);
      const now = performance.now();
      if (now - drawn < MIN_REDRAW_MS) return;
      drawn = now;
      const buffer = latest.current;
      for (const f of buffer) clock.push(f.frame.tick, f.at); // older ticks are ignored
      const tick = clock.renderTick(now);
      const next = tick === null ? null : sampleFrames(buffer, tick);
      // Same picture as the last one (waiting on the newest frame): do not re-render.
      setSample((prev) => (sameSample(prev, next) ? prev : next));
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [tickMs]);

  // Before the first animation frame has run (first paint, a resync) show the newest frame as it is.
  return sample ?? sampleFrames(frames, Infinity);
}

function sameSample(a: Sample | null, b: Sample | null): boolean {
  if (a === b) return true;
  return !!a && !!b && a.previous === b.previous && a.current === b.current && a.t === b.t;
}
