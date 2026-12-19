import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ActionDraft } from '@/domain/actions';
import { submitSequence } from '@/application/submitSequence';
import type { WorldSnapshot } from '@/domain/snapshot';
import { useApi } from './apiContext';
import { useWorldPaused } from './useWorldPaused';
import { SNAPSHOT_KEY } from './useSnapshot';

/**
 * Sends an action with the snapshot's `state_version`. No optimistic update: the cache changes
 * only when the refetched snapshot arrives. After any response (accepted, 409 stale, 422 …)
 * the snapshot is refetched so the screen shows what the server confirmed.
 */
export function useSubmitAction() {
  const api = useApi();
  const queryClient = useQueryClient();
  const paused = useWorldPaused();
  const mutation = useMutation({
    mutationFn: (draft: ActionDraft | readonly ActionDraft[]) => {
      const snapshot = queryClient.getQueryData<WorldSnapshot>(SNAPSHOT_KEY);
      if (!snapshot) throw new Error('No snapshot loaded yet; cannot send an action');
      const drafts: readonly ActionDraft[] = Array.isArray(draft) ? draft : [draft as ActionDraft];
      return submitSequence(api, drafts, snapshot.state_version);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: SNAPSHOT_KEY }),
  });
  // While the operator has paused the world, callers that disable on `isPending` stay disabled.
  return paused ? { ...mutation, isPending: true } : mutation;
}
