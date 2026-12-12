import { useEffect, useState } from 'react';
import { frameProgress } from '@/domain/battle';

/**
 * 0..1 progress of the animation from the previous frame to the current one, updated every
 * animation frame. It is derived from the clock, so a tab coming back from the background jumps
 * to the right place; a late frame holds at 1 (no extrapolation). Only changes re-render.
 */
export function useFrameProgress(receivedAt: number | null, tickMs: number): number {
  const [t, setT] = useState(1);
  useEffect(() => {
    if (receivedAt === null) return;
    let id = 0;
    const loop = () => {
      setT(frameProgress(performance.now(), receivedAt, tickMs));
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [receivedAt, tickMs]);
  return receivedAt === null ? 1 : t;
}
