import { createStore } from 'zustand/vanilla';

/**
 * UI-only: the server just refused something with `WORLD_PAUSED`, so actions are disabled until the
 * player re-checks (the notice's button, or a timeout). It is a note of the refusal, not world state:
 * the server stays the judge of every action.
 */
export interface WorldPauseState {
  paused: boolean;
  setPaused(paused: boolean): void;
}

export const worldPauseStore = createStore<WorldPauseState>()((set) => ({
  paused: false,
  setPaused: (paused) => set({ paused }),
}));
