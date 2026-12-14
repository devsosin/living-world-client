import { useEffect, useRef } from 'react';
import { currentGameSeconds, type WorldClock } from '@/domain/clock';
import {
  formatRemaining,
  incidentStateLabel,
  progressPercent,
  secondsLeft,
} from '@/domain/newsView';
import type { Incident } from '@/domain/world';
import { ContributeControls } from './ContributeControls';
import { useNow } from '@/ui/hooks/useNow';

interface Props {
  incident: Incident;
  regionName: string;
  clock: WorldClock;
  highlighted: boolean;
  /** The server offers `contribute_event` right now. */
  canContribute?: boolean;
}

/** One event: state badge, region, remaining game time and the server's progress. Contribution buttons only when the server offers them. */
export function IncidentCard({
  incident,
  regionName,
  clock,
  highlighted,
  canContribute = false,
}: Props) {
  const ref = useRef<HTMLLIElement>(null);
  // Picked on the map: bring the card into view (the list scrolls inside a small panel).
  useEffect(() => {
    if (highlighted) ref.current?.scrollIntoView?.({ block: 'nearest' });
  }, [highlighted]);
  const now = useNow(1000);
  const left = secondsLeft(incident, currentGameSeconds(clock, now));
  const percent = progressPercent(incident.progress);
  const active = incident.state === 'active';
  return (
    <li
      ref={ref}
      id={`incident-${incident.id}`}
      aria-current={highlighted ? 'true' : undefined}
      className={`rounded border px-2 py-1.5 text-sm ${highlighted ? 'border-amber-400' : 'border-neutral-700'}`}
    >
      <div className="flex items-baseline gap-2">
        <span
          className={`shrink-0 rounded px-1.5 text-xs ${active ? 'bg-amber-700 text-white' : 'bg-neutral-700 text-neutral-200'}`}
        >
          {incidentStateLabel(incident.state)}
        </span>
        <span className="font-semibold">{incident.title}</span>
        <span className="ml-auto shrink-0 text-xs text-neutral-400">{regionName}</span>
      </div>
      <div className="mt-1 flex items-center gap-2 text-xs text-neutral-400">
        <div
          role="progressbar"
          aria-label={`${incident.title} 진행`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-1.5 flex-1 overflow-hidden rounded bg-neutral-700"
        >
          <div className="h-full bg-amber-500" style={{ width: `${percent}%` }} />
        </div>
        <span className="tabular-nums">{percent}%</span>
        <span className="shrink-0">
          {left === null ? '기한 지남' : `남은 시간 ${formatRemaining(left)}`}
        </span>
      </div>
      {active && canContribute && <ContributeControls incident={incident} />}
    </li>
  );
}
