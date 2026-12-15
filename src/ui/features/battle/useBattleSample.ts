import { useEffect, useRef, useState } from 'react';
import { sampleFrames, TickClock, type Sample, type TimedFrame } from '@/domain/battle';

/**
 * What to draw now, from the buffered server frames, updated every animation frame. The picture
 * trails the newest frame by a small delay, and time runs on the server's tick numbers (see
 * `TickClock`), so frame arrival jitter does not show as stutter. Outcomes are the server's: the
 * sample only chooses which two real frames to blend and how far. Null until a frame exists.
 * Without a sample yet the newest frame is shown. One instance per battle (the caller remounts on a new `battle_id`).
 */
export function useBattleSample(frames: readonly TimedFrame[], tickMs: number): Sample | null {
  const latest = useRef(frames);
  useEffect(() => {
    latest.current = frames;
  }, [frames]);
  const [sample, setSample] = useState<Sample | null>(null);

  useEffect(() => {
    const clock = new TickClock(tickMs);
    let id = 0;
    const loop = () => {
      const buffer = latest.current;
      for (const f of buffer) clock.push(f.frame.tick, f.at); // older ticks are ignored
      const tick = clock.renderTick(performance.now());
      const next = tick === null ? null : sampleFrames(buffer, tick);
      // Same picture as the last one (waiting on the newest frame): do not re-render.
      setSample((prev) => (sameSample(prev, next) ? prev : next));
      id = requestAnimationFrame(loop);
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
