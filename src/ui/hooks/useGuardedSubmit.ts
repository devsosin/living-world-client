import { useRef, useState } from 'react';
import type { ActionDraft } from '@/domain/actions';
import { useWorldPaused } from './useWorldPaused';
import { useSubmitAction } from '@/ui/hooks/useSubmitAction';

/**
 * Sends one action at a time. The ref lock closes the gap before React re-renders `isPending`,
 * so a fast double click sends one request. A rejection keeps the server's reason on screen
 * until the next attempt (`explain` can reword it); the snapshot refetch is done by `useSubmitAction`.
 */
export function useGuardedSubmit(explain?: (e: Error) => string) {
  const mutation = useSubmitAction();
  const paused = useWorldPaused();
  const busy = useRef(false);
  const [rejection, setRejection] = useState<string | null>(null);

  function submit(draft: ActionDraft | readonly ActionDraft[], onSent?: () => void) {
    if (busy.current || paused) return;
    busy.current = true;
    setRejection(null);
    onSent?.();
    mutation.mutate(draft, {
      onError: (e) => setRejection(explain ? explain(e) : e.message),
      onSettled: () => {
        busy.current = false;
      },
    });
  }

  return {
    submit, // Paused counts as pending so every button wired to `pending` is disabled (the notice says why).
    pending: mutation.isPending || paused,
    rejection,
  };
}
