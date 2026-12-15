import { createStore } from 'zustand/vanilla';
import type { BattleId, LogLine } from '@/domain/battle';

/** Finished battles whose text log is kept for the play log's expandable summary. */
export const KEPT_BATTLE_LOGS = 20;

/**
 * The battle view's text log, kept after the battle so the play log can expand it. Ephemeral view
 * data built from server frames (gone on reload; the server's own event text stays in the log).
 */
export interface BattleLogState {
  logs: Readonly<Record<BattleId, readonly LogLine[]>>;
  save(battleId: BattleId, lines: readonly LogLine[]): void;
}

export const battleLogStore = createStore<BattleLogState>()((set) => ({
  logs: {},
  save: (battleId, lines) =>
    set((s) => {
      const ids = Object.keys(s.logs).map(Number);
      const drop = new Set(ids.filter((id) => id !== battleId).slice(0, -(KEPT_BATTLE_LOGS - 1)));
      const kept = Object.fromEntries(
        Object.entries(s.logs).filter(([id]) => !drop.has(Number(id))),
      );
      return { logs: { ...kept, [battleId]: lines } };
    }),
}));
