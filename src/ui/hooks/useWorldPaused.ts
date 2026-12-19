import { useQuery } from '@tanstack/react-query';
import { useStore } from 'zustand';
import type { WorldSnapshot } from '@/domain/snapshot';
import { worldPauseStore } from '@/state/worldPauseStore';
import { SNAPSHOT_KEY } from './useSnapshot';

/**
 * True while the snapshot says the clock is stopped (`clock_running === false`; a missing field is
 * running), or after the server refused an action with `WORLD_PAUSED` and until the player re-checks.
 * Reads the cached snapshot only (never fetches).
 */
export const useWorldPaused = (): boolean => {
  const refused = useStore(worldPauseStore, (s) => s.paused);
  const { data: stopped } = useQuery<WorldSnapshot, Error, boolean>({
    queryKey: SNAPSHOT_KEY,
    enabled: false,
    select: (s) => s.clock_running === false,
  });
  return refused || stopped === true;
};
