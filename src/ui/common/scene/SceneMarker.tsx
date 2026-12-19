import type { NearbyEntry } from '@/domain/nearby';
import { attitudeLabel, canEngage, nearbyKindLabel } from '@/domain/nearby';
import { directionText, ENGAGED_LABEL, entryTitle } from '@/domain/nearbyView';
import { NearbyIcon } from '@/ui/common/NearbyIcon';

/**
 * One marker on a scene: kind icon on a round plate, near ones larger. Hostile markers get a red triangle edge and a
 * "▲" (colour is never the only signal; the list says it in words). `highlighted` = the matching list row is picked.
 */
export function SceneMarker({
  entry,
  x,
  y,
  highlighted,
  onPick,
  label,
  danger,
}: {
  entry: NearbyEntry;
  x: number;
  y: number;
  highlighted?: boolean;
  onPick?: (entry: NearbyEntry) => void;
  /** Show the name under a near marker. */
  label?: boolean;
  /** A close fight: red plate and a ▲ (the strip below says it in words). */
  danger?: boolean;
}) {
  const near = entry.tier === 'near';
  const hostile = entry.attitude === 'hostile';
  const size = near ? 'h-11 w-11 text-xl' : 'h-9 w-9 text-base';
  return (
    <button
      type="button"
      data-marker={entry.id}
      data-hostile={hostile || undefined}
      data-engageable={canEngage(entry) || undefined}
      data-engaged={entry.engaged || undefined}
      aria-pressed={highlighted ?? false}
      onClick={() => onPick?.(entry)}
      aria-label={`${nearbyKindLabel(entry.kind)} ${entryTitle(entry)}, ${directionText(entry)}, ${attitudeLabel(entry.attitude)}${entry.engaged ? `, ${ENGAGED_LABEL}` : ''}`}
      className="absolute flex min-h-11 min-w-11 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center"
      style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
    >
      <span
        aria-hidden
        className={`relative flex items-center justify-center rounded-full border-2 bg-black/55 shadow ${size} ${
          danger
            ? 'border-red-300 bg-red-700/80'
            : hostile
              ? 'border-red-400'
              : 'border-neutral-200/70'
        } ${highlighted ? 'ring-2 ring-amber-300' : ''}`}
      >
        <NearbyIcon kind={entry.kind} />
        {entry.engaged && (
          <span className="absolute -top-1.5 -left-1.5 text-[10px] leading-none text-amber-300">
            ⚔
          </span>
        )}
        {hostile && (
          <span className="absolute -top-1.5 -right-1.5 text-[10px] leading-none text-red-400">
            ▲
          </span>
        )}
      </span>
      {label && near && (
        <span
          aria-hidden
          className="mt-0.5 max-w-20 truncate rounded bg-black/60 px-1 text-xs leading-tight text-white"
        >
          {entry.label}
        </span>
      )}
    </button>
  );
}
