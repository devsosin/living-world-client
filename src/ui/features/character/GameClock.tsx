import type { WorldClock } from '@/domain/clock';
import { currentGameSeconds, formatImperialTime } from '@/domain/clock';
import { useNow } from '@/ui/hooks/useNow';

/** Display-only game time; re-based on every new snapshot clock. */
export function GameClock({ clock }: { clock: WorldClock }) {
  const now = useNow(1000);
  return (
    <p aria-label="게임 시각" className="text-sm whitespace-nowrap tabular-nums text-neutral-300">
      {formatImperialTime(currentGameSeconds(clock, now))}
    </p>
  );
}
