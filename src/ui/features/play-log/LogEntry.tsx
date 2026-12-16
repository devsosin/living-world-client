import { eventDisplayText } from '@/domain/ai';
import { eventTag, isEventHighlighted, isNarration } from '@/domain/eventLog';
import type { WorldEvent } from '@/domain/events';
import { specialIcon } from '@/domain/specialEvents';
import { StagingMark } from '@/ui/common/StagingMark';

/** One confirmed event: kind chip + the server's template text. Narration is a quiet ambient line. */
export function LogEntry({ event, special = false }: { event: WorldEvent; special?: boolean }) {
  // The server sends move events with empty text (the map shows the move): no line at all.
  if (event.text === '') return null;
  if (event.kind === 'narration' && event.payload.variant === 'discovered') {
    // The reveal of a new trace has no event of its own: the server tags this line `discovered`.
    return (
      <li
        data-narration
        data-discovered
        className="my-0.5 flex items-baseline gap-2 rounded-r border-l-2 border-amber-400 bg-amber-400/10 py-1 pl-2"
      >
        <span aria-hidden="true">✦</span>
        <span className="font-semibold">{eventDisplayText(event)}</span>
        <StagingMark staging={event.staging} />
      </li>
    );
  }
  if (isNarration(event)) {
    // Ambient line: muted italic with a glyph; the sr-only prefix keeps it identifiable without color.
    return (
      <li
        data-narration
        className="flex items-baseline gap-1.5 py-0.5 pl-3 text-xs text-neutral-500 italic"
      >
        <span aria-hidden="true">·</span>
        <span className="sr-only">여정: </span>
        <span>{eventDisplayText(event)}</span>
        <StagingMark staging={event.staging} />
      </li>
    );
  }
  const strong = isEventHighlighted(event);
  if (special) {
    // What the highlight card folded into: a slightly accented line that stays in the history.
    return (
      <li className="special-line my-0.5 flex items-baseline gap-2 rounded-r border-l-2 border-amber-400 bg-amber-400/10 py-1 pl-2">
        <span aria-hidden="true">{specialIcon(event.kind)}</span>
        <span className="shrink-0 rounded bg-amber-700 px-1.5 text-xs text-white">
          {eventTag(event)}
        </span>
        <span className="font-semibold">{eventDisplayText(event)}</span>
        <StagingMark staging={event.staging} />
      </li>
    );
  }
  return (
    <li className="flex items-baseline gap-2 py-1">
      <span
        className={`shrink-0 rounded px-1.5 text-xs ${strong ? 'bg-amber-700 text-white' : 'bg-neutral-700 text-neutral-200'}`}
      >
        {eventTag(event)}
      </span>
      <span className={strong ? 'font-semibold' : undefined}>{eventDisplayText(event)}</span>
      <StagingMark staging={event.staging} />
    </li>
  );
}
