import { useEffect, useState } from 'react';
import type { WorldClock } from '@/domain/clock';
import { estimateGameSeconds } from '@/domain/gameTime';
import type { GameSeconds } from '@/domain/types';

const TICK_MS = 200;

/**
 * Game time extrapolated from the snapshot clock. Only ticks (every 200 ms) while `running`, so a map at rest
 * does not re-render. `receivedAtMs` is when the snapshot arrived (`dataUpdatedAt`).
 */
export function useGameSeconds(
  clock: WorldClock,
  receivedAtMs: number,
  running: boolean,
): GameSeconds {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNowMs(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, [running]);
  return estimateGameSeconds(clock, receivedAtMs, running ? nowMs : receivedAtMs);
}
