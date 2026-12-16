import { canApproach } from '@/domain/nearbyView';
import { timeOfDay } from '@/domain/clock';
import { findLocation, placePlayer } from '@/domain/mapPosition';
import type { NearbyEntry } from '@/domain/nearby';
import { layoutMarkers, sceneIdFor, type RingBox, type SceneFrame } from '@/domain/sceneView';
import type { WorldSnapshot } from '@/domain/snapshot';
import { bearingBetween, headingAtFraction, travelLine } from '@/domain/travelView';
import { SceneBackdrop } from '@/ui/common/scene/SceneBackdrop';
import { SceneCharacter } from '@/ui/common/scene/SceneCharacter';
import { SceneMarker } from '@/ui/common/scene/SceneMarker';
import { useGameSeconds } from '@/ui/hooks/useGameSeconds';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';

/** The heading is up; the character stands low-centre, so the ring is lifted and flattened (design/29 7.1). */
const RING: RingBox = { cx: 0.5, cy: 0.42, rx: 0.44, ry: 0.28 };
const FEET = { x: 0.5, y: 0.9 };
/** At most this many markers at once (design/29 5.3). */
const MAX_MARKERS = 4;
/** Walking 12 fps, running faster (design/29 5.2). */
const WALK_FPS = 12;

/**
 * 이동 중 3인칭 캐릭터 뷰 (design/29 5): the terrain painting under the character, seen from behind and swaying
 * while it walks; what was found nearby is a marker, a hostile group close enough to fight turns red. Display only:
 * the one request it can send is `approach_nearby` (전투 시작), and the server may refuse it. There is no cancel
 * button here (the map's point popup and the status bar have it). Renders nothing unless the server says we move.
 */
export function TravelScene({ className }: { className?: string }) {
  const { data, dataUpdatedAt } = useSnapshot();
  if (!data?.movement) return null;
  return <Moving snapshot={data} receivedAtMs={dataUpdatedAt} className={className} />;
}

function Moving({
  snapshot,
  receivedAtMs,
  className,
}: {
  snapshot: WorldSnapshot;
  receivedAtMs: number;
  className?: string;
}) {
  const { map, character, movement, clock, nearby } = snapshot;
  const now = useGameSeconds(clock, receivedAtMs, true);
  const folded = useUiStore((s) => s.travelSceneFolded);
  const setFolded = useUiStore((s) => s.setTravelSceneFolded);
  const pickedId = useUiStore((s) => s.pickedNearbyId);
  const pick = useUiStore((s) => s.pickNearby);
  const setTab = useUiStore((s) => s.setMobileTab);
  const setRefTab = useUiStore((s) => s.setRefTab);
  const { submit, pending, rejection } = useGuardedSubmit();
  const place = placePlayer(map, character.position, now, movement, clock.game_time_seconds);
  const fraction = place && place.kind !== 'node' && place.kind !== 'point' ? place.fraction : 0;
  const sceneId = place ? sceneIdFor(map, place.point) : null;
  let heading: number | null = null;
  if (place?.kind === 'path') heading = headingAtFraction(place.path, fraction);
  else if (place?.kind === 'route') {
    const from = findLocation(map, place.from)?.point;
    const to = findLocation(map, place.to)?.point;
    heading = from && to ? bearingBetween(from, to) : null;
  }
  // No usable leg: keep north up rather than guessing.
  const frame: SceneFrame =
    heading === null ? { kind: 'north' } : { kind: 'heading', degrees: heading };
  const { markers } = layoutMarkers(nearby?.entries ?? [], frame, RING, { maxTotal: MAX_MARKERS });
  if (!movement) return null;
  const line = travelLine(map, movement, fraction, now);
  const run = (movement.mode ?? 'walk') === 'run';
  const picked = markers.find((m) => m.entry.id === pickedId)?.entry ?? null;
  const showList = (id: string) => {
    pick(id);
    setTab('surroundings');
    setRefTab('surroundings');
  };
  const onPick = (e: NearbyEntry) => {
    if (e.engageable) pick(e.id);
    else showList(e.id);
  };
  const engage = picked?.engageable ? picked : null;
  return (
    <section
      aria-label="이동 장면"
      className={`shrink-0 border-b border-neutral-700 bg-neutral-900 ${className ?? ''}`}
    >
      {!folded && (
        <SceneBackdrop
          sceneId={sceneId}
          time={timeOfDay(now)}
          freeHeight
          data-testid="travel-scene"
          className="h-[180px] lg:h-[200px]"
        >
          <SceneCharacter x={FEET.x} y={FEET.y} moving run={run} fps={WALK_FPS} />
          {markers.map((m) => (
            <SceneMarker
              key={m.entry.id}
              entry={m.entry}
              x={m.x}
              y={m.y}
              danger={m.entry.engageable}
              highlighted={pickedId === m.entry.id}
              onPick={onPick}
            />
          ))}
        </SceneBackdrop>
      )}
      {engage && !folded && (
        <div className="flex flex-wrap items-center gap-2 border-t border-red-500/50 bg-red-950/60 px-3 py-2 text-sm">
          <span className="min-w-0 flex-1 truncate">
            <span className="font-semibold text-red-300">▲ 가까움·적대</span> {engage.label}
          </span>
          {canApproach(snapshot.available_actions) && (
            <button
              type="button"
              disabled={pending}
              onClick={() => submit({ action_id: 'approach_nearby', target_id: engage.id })}
              className="min-h-11 rounded border border-red-400 bg-red-700 px-3 text-sm font-semibold text-white hover:bg-red-600 disabled:opacity-50"
            >
              전투 시작
            </button>
          )}
          <button
            type="button"
            onClick={() => showList(engage.id)}
            className="min-h-11 rounded border border-neutral-500 bg-neutral-800 px-3 text-sm hover:bg-neutral-700"
          >
            자세히
          </button>
        </div>
      )}
      {rejection && (
        <p role="alert" className="px-3 py-1 text-sm text-red-400">
          {rejection}
        </p>
      )}
      <div className="flex items-center gap-2 px-3 py-1.5 text-sm">
        <div className="min-w-0 flex-1">
          <p className="truncate">
            <span className="font-semibold">{line.title}</span>{' '}
            <span className="text-neutral-400">· {line.detail}</span>
          </p>
          <div
            role="progressbar"
            aria-label="이동 진행"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(line.fraction * 100)}
            className="mt-1 h-1 overflow-hidden rounded bg-neutral-700"
          >
            <div className="h-full bg-amber-300" style={{ width: `${line.fraction * 100}%` }} />
          </div>
        </div>
        <button
          type="button"
          aria-expanded={!folded}
          aria-label={folded ? '이동 장면 펼치기' : '이동 장면 접기'}
          onClick={() => setFolded(!folded)}
          className="min-h-11 min-w-11 rounded text-neutral-400 hover:bg-neutral-800"
        >
          {folded ? '▾' : '▴'}
        </button>
      </div>
    </section>
  );
}
