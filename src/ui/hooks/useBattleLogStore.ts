import { useStore } from 'zustand';
import { battleLogStore, type BattleLogState } from '@/state/battleLogStore';

export function useBattleLogStore<T>(selector: (s: BattleLogState) => T): T {
  return useStore(battleLogStore, selector);
}

export const saveBattleLog = (...args: Parameters<BattleLogState['save']>) =>
  battleLogStore.getState().save(...args);
