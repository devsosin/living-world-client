import { useMemo } from 'react';
import { battleGrowth, type BattleId } from '@/domain/battle';
import { useEventLog } from '@/ui/hooks/useEventLog';

/** Growth events the server confirmed for the army after this battle (empty until they arrive). */
export function useBattleGrowth(battleId: BattleId) {
  const log = useEventLog();
  return useMemo(() => battleGrowth(log, battleId), [log, battleId]);
}
