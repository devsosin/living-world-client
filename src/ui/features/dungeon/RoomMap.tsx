import { dungeonMapView, roomKindLabel } from '@/domain/dungeonView';
import { RoomIcon } from '@/ui/common/RoomIcon';
import type { DungeonRun } from '@/domain/places';

/** Simple room line: ✓ cleared rooms, ● the room you are in, then how many ways lead on. */
export function RoomMap({ run }: { run: DungeonRun }) {
  const { steps, choices } = dungeonMapView(run);
  return (
    <ol
      aria-label="지나온 방"
      className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-300"
    >
      {steps.map((s, i) => (
        <li key={s.id} className="flex items-center gap-1.5">
          {i > 0 && (
            <span aria-hidden className="text-neutral-600">
              ─
            </span>
          )}
          {s.state === 'cleared' ? (
            <span
              className="flex h-8 min-w-8 items-center justify-center rounded border border-emerald-700 bg-emerald-950 px-1 text-emerald-300"
              title="지나온 방"
            >
              <span aria-hidden>✓</span>
              <span className="sr-only">지나온 방 {i + 1}</span>
            </span>
          ) : (
            <span
              aria-current="step"
              className="flex h-8 items-center gap-1 rounded border border-amber-300 bg-amber-300/10 px-2 font-semibold text-amber-200"
            >
              <RoomIcon kind={s.kind ?? 'unknown'} />
              현재 · {roomKindLabel(s.kind ?? 'unknown')}
              {s.done && ' ✓'}
            </span>
          )}
        </li>
      ))}
      {choices.length > 0 && (
        <li className="flex items-center gap-1.5 text-neutral-400">
          <span aria-hidden className="text-neutral-600">
            ─
          </span>
          <span className="flex h-8 items-center rounded border border-dashed border-neutral-600 px-2">
            <span aria-hidden>?&nbsp;</span>갈림길 {choices.length}
          </span>
        </li>
      )}
    </ol>
  );
}
