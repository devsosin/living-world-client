import { useId, useState } from 'react';
import { tradeSummaryText } from '@/domain/logGroups';
import type { WorldEvent } from '@/domain/events';

/** One log line per shop visit; the individual trades are in the shop sheet and, opened here, below. */
export function TradeSummaryEntry({
  events,
}: {
  events: readonly Extract<WorldEvent, { kind: 'shop_traded' }>[];
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <li className="py-1">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-9 pointer-coarse:min-h-11 w-full items-baseline gap-2 text-left"
      >
        <span className="shrink-0 rounded bg-neutral-700 px-1.5 text-xs text-neutral-200">
          거래
        </span>
        <span>{tradeSummaryText(events)}</span>
        <span aria-hidden="true" className="ml-auto shrink-0 text-xs text-neutral-400">
          {open ? '접기 ▲' : '펼치기 ▼'}
        </span>
      </button>
      {open && (
        <ul id={id} className="mt-1 border-l-2 border-neutral-700 pl-3 text-xs text-neutral-300">
          {events.map((e) => (
            <li key={e.seq}>{e.text}</li>
          ))}
        </ul>
      )}
    </li>
  );
}
