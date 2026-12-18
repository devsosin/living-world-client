import { useId, useState } from 'react';
import { growthSummaryText, type GrowthEvent } from '@/domain/logGroups';

/** One line for a run of army growth events, closed by default; opened it lists each unit's server line. */
export function GrowthSummaryEntry({ events }: { events: readonly GrowthEvent[] }) {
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
          성장
        </span>
        <span>{growthSummaryText(events)}</span>
        <span aria-hidden="true" className="ml-auto shrink-0 text-xs text-neutral-400">
          {open ? '접기 ▲' : '펼치기 ▼'}
        </span>
      </button>
      {open && (
        <ul id={id} className="mt-1 border-l-2 border-neutral-700 pl-3 text-xs text-neutral-300">
          {events.map((e) => (
            <li key={e.seq} className={e.kind === 'unit_level_up' ? 'text-amber-300' : undefined}>
              {e.text}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
