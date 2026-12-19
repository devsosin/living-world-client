import { useStore } from 'zustand';
import { worldPauseStore } from '@/state/worldPauseStore';

/** True after the server refused an action with `WORLD_PAUSED` and until the player re-checks. */
export const useWorldPaused = (): boolean => useStore(worldPauseStore, (s) => s.paused);
