import { eventLabel, isHighlighted } from '@/domain/eventLog';
import type { WorldEvent } from '@/domain/events';

/** One confirmed event: kind chip + the server's template text. */
export function LogEntry({ event }: { event: WorldEvent }) {
  const strong = isHighlighted(event.kind);
  return (
    <li className="flex items-baseline gap-2 py-1">
      <span
        className={`shrink-0 rounded px-1.5 text-xs ${strong ? 'bg-amber-700 text-white' : 'bg-neutral-700 text-neutral-200'}`}
      >
        {eventLabel(event.kind)}
      </span>
      <span className={strong ? 'font-semibold' : undefined}>{event.text}</span>
    </li>
  );
}
