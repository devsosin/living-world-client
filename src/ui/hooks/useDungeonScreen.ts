import { dungeonOf, lastOutcome, outcomeKey, type DungeonOutcome } from '@/domain/dungeonView';
import type { DungeonRun } from '@/domain/places';
import { useBattleStore } from './useBattleStore';
import { useEventLog } from './useEventLog';
import { useSnapshot } from './useSnapshot';
import { useUiStore } from './useUiStore';

export type DungeonScreenState =
  | { screen: 'run'; run: DungeonRun }
  | { screen: 'summary'; outcome: DungeonOutcome }
  | { screen: null };

/**
 * Which dungeon screen replaces the log: the run (server `snapshot.dungeon`, so a reload resumes
 * it) or, after a clear/fail event the player has not closed yet, the summary. A battle always
 * comes first: the battle screen shows until its result is dismissed, then this takes over again.
 */
export function useDungeonScreen(): DungeonScreenState {
  const { data } = useSnapshot();
  const log = useEventLog();
  const inBattle = useBattleStore((s) => s.phase !== 'idle');
  const dismissed = useUiStore((s) => s.dismissedDungeonOutcome);
  if (inBattle || !data) return { screen: null };
  const run = dungeonOf(data);
  if (run) return { screen: 'run', run };
  const outcome = lastOutcome(log);
  if (outcome && outcomeKey(outcome) !== dismissed) return { screen: 'summary', outcome };
  return { screen: null };
}
