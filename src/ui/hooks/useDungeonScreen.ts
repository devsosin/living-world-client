import { dungeonOf } from '@/domain/dungeonView';
import type { DungeonRun } from '@/domain/places';
import { useBattleStore } from './useBattleStore';
import { useSnapshot } from './useSnapshot';

export type DungeonScreenState = { screen: 'run'; run: DungeonRun } | { screen: null };

/**
 * The dungeon run screen (server `snapshot.dungeon`, so a reload resumes it). A battle always
 * comes first: the battle screen shows until its result is dismissed, then the run takes over again.
 */
export function useDungeonScreen(): DungeonScreenState {
  const { data } = useSnapshot();
  const inBattle = useBattleStore((s) => s.phase !== 'idle');
  if (inBattle || !data) return { screen: null };
  const run = dungeonOf(data);
  if (run) return { screen: 'run', run };
  return { screen: null };
}
