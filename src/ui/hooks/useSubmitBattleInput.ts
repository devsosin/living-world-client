import { useMutation } from '@tanstack/react-query';
import type { BattleInputDraft } from '@/domain/battle';
import { useApi } from './apiContext';

/**
 * Sends a battle input. No optimistic update and no snapshot refetch: the result shows up in a
 * later frame from the socket. A rejection (`ApiError.code`, e.g. `OUT_OF_RANGE`) is left to the
 * caller to display.
 */
export function useSubmitBattleInput(battleId: number) {
  const api = useApi();
  return useMutation({
    mutationFn: (input: BattleInputDraft) => api.submitBattleInput(battleId, input),
  });
}
