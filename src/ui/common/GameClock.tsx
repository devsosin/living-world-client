import type { WorldClock } from '@/domain/clock';
import { currentGameSeconds, formatImperialTime, timeOfDay } from '@/domain/clock';
import { useNow } from '@/ui/hooks/useNow';

/** Display-only game time; re-based on every new snapshot clock. `withPeriod` adds 새벽/아침/낮/저녁/밤. */
export function GameClock({
  clock,
  withPeriod = false,
  className = 'text-sm text-neutral-300',
}: {
  clock: WorldClock;
  withPeriod?: boolean;
  className?: string;
}) {
  const now = useNow(1000);
  const seconds = currentGameSeconds(clock, now);
  return (
    <p aria-label="게임 시각" className={`whitespace-nowrap tabular-nums ${className}`}>
      {formatImperialTime(seconds)}{' '}
      {withPeriod ? <span className="ml-2 text-neutral-400">· {timeOfDay(seconds)}</span> : null}
    </p>
  );
}
