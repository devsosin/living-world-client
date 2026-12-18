import { formatCountdown } from '@/domain/partyView';
import { useCountdown } from '@/ui/hooks/useCountdown';

/** "0:42" until `expiresAtMs` (server real time); spoken as seconds. */
export function Countdown({ expiresAtMs, className }: { expiresAtMs: number; className?: string }) {
  const left = useCountdown(expiresAtMs);
  return (
    <span className={`tabular-nums ${className ?? ''}`} aria-label={`${left}초 남음`}>
      {formatCountdown(left)}
    </span>
  );
}
