import {
  attitudeLabel,
  canEngage,
  nearbyKindLabel,
  trendLabel,
  type NearbyEntry,
} from '@/domain/nearby';
import {
  attitudeTone,
  directionText,
  distanceText,
  ENGAGED_LABEL,
  entryTitle,
  trendArrow,
} from '@/domain/nearbyView';
import { isNotable, NOTABLE_LABEL } from '@/domain/variant';
import { NearbyIcon } from '@/ui/common/NearbyIcon';
import { TONE_CLASS } from '@/ui/common/nearbyTone';
import { NotableChip } from './NotableChip';

/** One list row: kind icon, name and size, attitude chip; distance and trend below (the bearing is the group's heading). */
export function NearbyItem({
  entry,
  onOpen,
  fresh = false,
  highlighted = false,
}: {
  entry: NearbyEntry;
  onOpen: () => void;
  /** A trace the player has not seen yet: fades in with a ● mark. */
  fresh?: boolean;
  /** Picked from the scene: the row is marked and scrolled into view by the list. */
  highlighted?: boolean;
}) {
  const title = entryTitle(entry);
  const direction = directionText(entry);
  const attitude = attitudeLabel(entry.attitude);
  const trend = entry.trend ? trendLabel(entry.trend) : null;
  const arrow = trendArrow(entry.trend);
  const notable = isNotable(entry);
  return (
    <li
      className={fresh ? 'sign-fade-in' : undefined}
      data-fresh={fresh || undefined}
      data-entry={entry.id}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${nearbyKindLabel(entry.kind)} ${title}, ${direction}, ${attitude}${trend ? `, ${trend}` : ''}${notable ? `, ${NOTABLE_LABEL}` : ''}${entry.engaged ? `, ${ENGAGED_LABEL}` : ''}${canEngage(entry) ? ', 전투 가능' : ''}${fresh ? ', 새로 드러남' : ''}. 자세히`}
        className={`flex min-h-11 w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-neutral-800 ${highlighted ? 'bg-amber-300/10 ring-1 ring-amber-300' : ''}`}
      >
        <span aria-hidden className="flex w-8 shrink-0 justify-center text-lg">
          <NearbyIcon kind={entry.kind} />
        </span>
        <span aria-hidden className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-center gap-1.5 text-sm">
            <span className="truncate">{title}</span>
            {notable && <NotableChip />}
            {fresh && (
              <span aria-hidden className="text-amber-300">
                ●
              </span>
            )}
          </span>
          <span className="truncate text-xs text-neutral-400">
            {distanceText(entry)}
            {trend && ` · ${arrow} ${trend}`}
          </span>
        </span>
        <span
          aria-hidden
          className={`shrink-0 rounded border px-1.5 py-0.5 text-xs ${TONE_CLASS[attitudeTone(entry.attitude)]}`}
        >
          {attitude}
        </span>
        {entry.engaged && (
          <span
            aria-hidden
            data-engaged
            className="shrink-0 rounded border border-amber-300/70 bg-amber-900/40 px-1.5 py-0.5 text-xs font-semibold text-amber-200"
          >
            ⚔ {ENGAGED_LABEL}
          </span>
        )}
        {canEngage(entry) && (
          <span
            aria-hidden
            data-engageable
            className="shrink-0 rounded border border-red-400 bg-red-700 px-1.5 py-0.5 text-xs font-semibold text-white"
          >
            ▲ 전투 가능
          </span>
        )}
      </button>
    </li>
  );
}
