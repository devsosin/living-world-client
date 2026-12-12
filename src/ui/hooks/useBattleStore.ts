import { useStore } from 'zustand';
import { battleStore, type BattleState } from '@/state/battleStore';

export function useBattleStore<T>(selector: (s: BattleState) => T): T {
  return useStore(battleStore, selector);
}
