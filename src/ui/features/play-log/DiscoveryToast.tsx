import { useEffect, useState } from 'react';
import { skillEventText } from '@/domain/skillFeedback';
import type { EventKind, WorldEvent } from '@/domain/events';
import { useEventLog } from '@/ui/hooks/useEventLog';
import { useSnapshot } from '@/ui/hooks/useSnapshot';

/** Growth ticks worth a small pop-up on top of the log line; big moments get a highlight card (SpecialEventBanner). */
const TOAST_KINDS: readonly EventKind[] = [
  'skill_seen',
  'skill_mastery_up',
  'weapon_proficiency_up',
];

/** Seconds a toast stays up. */
const SHOW_MS = 6000;

/**
 * Toast for a server-confirmed discovery/growth event that arrives while the screen is open
 * (events up to the first snapshot are history, no toast). Text is the server's template.
 */
export function DiscoveryToast() {
  const log = useEventLog();
  const { data } = useSnapshot();
  const [baseline, setBaseline] = useState<number | null>(null);
  const [closed, setClosed] = useState(0);
  if (baseline === null && data) setBaseline(data.seq);
  const latest = log.findLast(
    (e: WorldEvent) => TOAST_KINDS.includes(e.kind) && baseline !== null && e.seq > baseline,
  );
  const seq = latest?.seq ?? 0;
  useEffect(() => {
    if (!seq) return;
    const id = setTimeout(() => setClosed(seq), SHOW_MS);
    return () => clearTimeout(id);
  }, [seq]);
  if (!latest || latest.seq <= closed) return null;
  return (
    <div
      role="status"
      className="pointer-events-auto absolute top-2 right-2 left-2 z-10 flex items-start justify-between gap-2 rounded border border-amber-300 bg-neutral-900 px-3 py-2 text-sm shadow-lg lg:left-auto lg:max-w-sm"
    >
      <span>{skillEventText(latest, data?.catalog?.skills) ?? latest.text}</span>
      <button
        type="button"
        aria-label="알림 닫기"
        onClick={() => setClosed(latest.seq)}
        className="min-h-6 shrink-0 text-neutral-400"
      >
        ✕
      </button>
    </div>
  );
}
