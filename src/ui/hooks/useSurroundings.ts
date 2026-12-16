import { useEffect } from 'react';
import { timeOfDay } from '@/domain/clock';
import { unseenSignIds } from '@/domain/explorationView';
import { findLocation, placePlayer } from '@/domain/mapPosition';
import { isApproachingHostile } from '@/domain/nearbyView';
import { sceneIdForPlace } from '@/domain/travelView';
import type { WorldSnapshot } from '@/domain/snapshot';
import { useSnapshot } from './useSnapshot';
import { useUiStore } from './useUiStore';

/** Key of the exploration hint (changes when it gets a step or a bearing). */
const hintKeyOf = (hint: { step: number; bearing?: string } | undefined) =>
  hint ? `${hint.step}:${hint.bearing ?? ''}` : '';

/**
 * What the 주변 tab shows beyond the list: traces the player has not seen yet, a new hint, and whether anything
 * calls for the dot on the tab label (design/29 6.1). Traces and the hint already there when the first data came in
 * are not news (a reload must not flag them). UI-only bookkeeping; nothing here is game state.
 */
export function useSurroundingsAlerts() {
  const { data } = useSnapshot();
  const baseline = useUiStore((s) => s.signBaseline);
  const setBaseline = useUiStore((s) => s.setSignBaseline);
  const seen = useUiStore((s) => s.seenSignIds);
  const seenHint = useUiStore((s) => s.seenHintKey);
  const setSeenHint = useUiStore((s) => s.setSeenHintKey);
  const markSeen = useUiStore((s) => s.markSignsSeen);
  const nearby = data?.nearby;
  const hint = data?.exploration?.hint;
  const hintKey = hintKeyOf(hint);
  useEffect(() => {
    if (baseline === null && data) {
      setBaseline(nearby?.entries.filter((e) => e.tier === 'sign').map((e) => e.id) ?? []);
      setSeenHint(hintKey);
    }
  }, [baseline, data, nearby, hintKey, setBaseline, setSeenHint]);
  const freshSigns = baseline === null ? [] : unseenSignIds(nearby, [...seen, ...baseline]);
  const freshHint = baseline !== null && hintKey !== '' && hintKey !== seenHint;
  const approaching = nearby?.entries.some(isApproachingHostile) ?? false;
  return {
    freshSigns,
    freshHint,
    /** The dot on the tab label. */
    alert: freshSigns.length > 0 || freshHint || approaching,
    /** Everything shown so far counts as seen. */
    markAllSeen: () => {
      if (freshSigns.length > 0) markSeen([...seen, ...freshSigns]);
      if (freshHint) setSeenHint(hintKey);
    },
    markSignSeen: (id: string) => markSeen([...seen, id]),
  };
}

/** Where the character is and which painting fits, from the confirmed snapshot (display only). */
export function sceneOfSnapshot(snapshot: WorldSnapshot) {
  const { map, character, movement, clock } = snapshot;
  const place = placePlayer(
    map,
    character.position,
    clock.game_time_seconds,
    movement,
    clock.game_time_seconds,
  );
  const locationKind = place?.kind === 'node' ? findLocation(map, place.location)?.kind : undefined;
  return {
    sceneId: place ? sceneIdForPlace(map, place, locationKind) : null,
    time: timeOfDay(clock.game_time_seconds),
    moving: movement !== null || character.position.type === 'on_route',
  };
}
