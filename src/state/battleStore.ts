import { createStore } from 'zustand/vanilla';
import type { BattleEnd, BattleMessage, BattleStartInfo } from '@/domain/battle';
import { applyMessage, begin, finish, IDLE, type BattleData } from './battleTransitions';

/**
 * Battle frames as the server sent them. This is an ephemeral stream (not world state, no
 * `seq`), so it is not in TanStack Query; the store only holds it for the view. No prediction:
 * data changes only through these server-fed actions.
 */
export interface BattleState extends BattleData {
  /** `battle_frame` / `battle_snapshot` from the socket (`RealtimeHandlers.onBattle`). */
  receive(message: BattleMessage): void;
  /** `battle_started` world event. */
  startBattle(start: BattleStartInfo): void;
  /** `battle_ended` world event. */
  endBattle(end: BattleEnd): void;
  /** Leave the result screen. */
  clear(): void;
  /** Forget everything, including the dismissed battle (tests, a new session). */
  reset(): void;
}

export function createBattleStore(now: () => number = () => performance.now()) {
  return createStore<BattleState>()((set) => ({
    ...IDLE,
    receive: (message) => set((s) => applyMessage(s, message, now())),
    startBattle: (start) => set((s) => begin(s, start)),
    endBattle: (end) => set((s) => finish(s, end)),
    reset: () => set({ ...IDLE }),
    clear: () => set((s) => ({ ...IDLE, closedId: s.start?.battle_id ?? s.closedId })),
  }));
}

export const battleStore = createBattleStore();
