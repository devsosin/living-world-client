import { eventTag, isEventHighlighted, isNarration } from '@/domain/eventLog';
import type { WorldEvent } from '@/domain/events';

/** One confirmed event: kind chip + the server's template text. Narration is a quiet ambient line. */
export function LogEntry({ event }: { event: WorldEvent }) {
  if (isNarration(event)) {
    // Ambient line: muted italic with a glyph; the sr-only prefix keeps it identifiable without color.
    return (
      <li
        data-narration
        className="flex items-baseline gap-1.5 py-0.5 pl-3 text-xs text-neutral-500 italic"
      >
        <span aria-hidden="true">·</span>
        <span className="sr-only">여정: </span>
        <span>{event.text}</span>
      </li>
    );
  }
  const strong = isEventHighlighted(event);
  return (
    <li className="flex items-baseline gap-2 py-1">
      <span
        className={`shrink-0 rounded px-1.5 text-xs ${strong ? 'bg-amber-700 text-white' : 'bg-neutral-700 text-neutral-200'}`}
      >
        {eventTag(event)}
      </span>
      <span className={strong ? 'font-semibold' : undefined}>{event.text}</span>
    </li>
  );
}
