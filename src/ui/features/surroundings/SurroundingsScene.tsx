import { useMemo } from 'react';
import type { TimeOfDay } from '@/domain/clock';
import type { NearbyEntry } from '@/domain/nearby';
import { BEARING_ORDER, layoutMarkers, placeMarker, type RingBox } from '@/domain/sceneView';
import type { ExplorationHint } from '@/domain/specialActions';
import { bearingLabel } from '@/domain/nearby';
import { SceneBackdrop } from '@/ui/common/scene/SceneBackdrop';
import { SceneCharacter } from '@/ui/common/scene/SceneCharacter';
import { SceneMarker } from '@/ui/common/scene/SceneMarker';

/** Character stands low-centre; the rings are an ellipse around the point between its feet and its head (3/4 view). */
const RING: RingBox = { cx: 0.5, cy: 0.48, rx: 0.42, ry: 0.3 };
/** Letters N..NW hug the edge. */
const COMPASS: RingBox = { cx: 0.5, cy: 0.5, rx: 0.47, ry: 0.44 };
const FEET = { x: 0.5, y: 0.82 };
const LETTERS: Record<string, string> = {
  n: 'N',
  ne: 'NE',
  e: 'E',
  se: 'SE',
  s: 'S',
  sw: 'SW',
  w: 'W',
  nw: 'NW',
};

/**
 * 주변 탭의 3인칭 장면 (design/29 6.3): north is up and fixed, the character stands in the middle, every listed
 * entry is a marker on a distance ring (가까움 inner, 먼 곳 middle, 흔적 outer); more than 3 in one direction fold
 * into "+N". Tapping a marker picks the matching list row. Display only.
 */
export function SurroundingsScene({
  sceneId,
  time,
  moving,
  entries,
  hint,
  pickedId,
  onPick,
}: {
  sceneId: string | null;
  time: TimeOfDay;
  moving: boolean;
  entries: readonly NearbyEntry[];
  hint?: ExplorationHint;
  pickedId: string | null;
  onPick: (id: string) => void;
}) {
  const { markers, overflow } = useMemo(
    () => layoutMarkers(entries, { kind: 'north' }, RING),
    [entries],
  );
  const hintAt =
    hint?.step !== undefined && hint.step >= 2 && hint.bearing
      ? placeMarker(hint.bearing, 'sign', { kind: 'north' }, RING)
      : null;
  return (
    <SceneBackdrop
      sceneId={sceneId}
      time={time}
      data-testid="surroundings-scene"
      className="mx-auto max-w-xl wide:max-w-sm shrink-0 border-b border-neutral-700"
    >
      {BEARING_ORDER.map((b) => {
        const p = placeMarker(b, 'far', { kind: 'north' }, COMPASS, 1)!;
        return (
          <span
            key={b}
            aria-hidden
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-[10px] font-semibold text-white/55"
            style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
          >
            {LETTERS[b]}
          </span>
        );
      })}
      {/* "여기": a small ring under the feet. */}
      <span
        aria-hidden
        className="absolute h-3 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/50"
        style={{ left: `${FEET.x * 100}%`, top: `${FEET.y * 100}%` }}
      />
      <SceneCharacter x={FEET.x} y={FEET.y} moving={moving} />
      {hintAt && hint?.bearing && (
        <span
          data-testid="scene-hint"
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-xs text-amber-200 drop-shadow"
          style={{ left: `${hintAt.x * 100}%`, top: `${hintAt.y * 100}%` }}
        >
          <span aria-hidden>┅▸ 어딘가</span>
          <span className="sr-only">{bearingLabel(hint.bearing)}쪽 어딘가</span>
        </span>
      )}
      {markers.map((m) => (
        <SceneMarker
          key={m.entry.id}
          entry={m.entry}
          x={m.x}
          y={m.y}
          label
          highlighted={pickedId === m.entry.id}
          onPick={(e) => onPick(e.id)}
        />
      ))}
      {overflow.map((o) => (
        <span
          key={o.bearing}
          data-testid={`scene-more-${o.bearing}`}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded bg-black/60 px-1 text-xs text-white"
          style={{ left: `${o.x * 100}%`, top: `${o.y * 100}%` }}
        >
          <span aria-hidden>+{o.count}</span>
          <span className="sr-only">
            {bearingLabel(o.bearing)}쪽에 {o.count}개 더
          </span>
        </span>
      ))}
    </SceneBackdrop>
  );
}
