import { useId, useState } from 'react';
import { upkeepSummaryText, type UpkeepEvent } from '@/domain/logGroups';
import type { WorldEvent } from '@/domain/events';

/** One line for a daily settlement, closed by default; opened it lists the server's line of each unit. */
export function UpkeepSummaryEntry({
  settled,
  events,
}: {
  settled: Extract<WorldEvent, { kind: 'upkeep_settled' }>;
  events: readonly UpkeepEvent[];
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const trouble = settled.payload.unpaid.length + settled.payload.starving.length > 0;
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
          정산
        </span>
        <span className={trouble ? 'text-red-300' : undefined}>
          {upkeepSummaryText(settled, events)}
        </span>
        <span aria-hidden="true" className="ml-auto shrink-0 text-xs text-neutral-400">
          {open ? '접기 ▲' : '펼치기 ▼'}
        </span>
      </button>
      {open && (
        <ul id={id} className="mt-1 border-l-2 border-neutral-700 pl-3 text-xs text-neutral-300">
          <li>{settled.text}</li>
          {events.map((e) => (
            <li key={e.seq}>{e.text}</li>
          ))}
        </ul>
      )}
    </li>
  );
}
