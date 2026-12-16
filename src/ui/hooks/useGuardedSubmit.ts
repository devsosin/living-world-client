import { useRef, useState } from 'react';
import type { ActionDraft } from '@/domain/actions';
import { useSubmitAction } from '@/ui/hooks/useSubmitAction';

/**
 * Sends one action at a time. The ref lock closes the gap before React re-renders `isPending`,
 * so a fast double click sends one request. A rejection keeps the server's reason on screen
 * until the next attempt; the snapshot refetch is done by `useSubmitAction`.
 */
export function useGuardedSubmit() {
  const mutation = useSubmitAction();
  const busy = useRef(false);
  const [rejection, setRejection] = useState<string | null>(null);

  function submit(draft: ActionDraft | readonly ActionDraft[], onSent?: () => void) {
    if (busy.current) return;
    busy.current = true;
    setRejection(null);
    onSent?.();
    mutation.mutate(draft, {
      onError: (e) => setRejection(e.message),
      onSettled: () => {
        busy.current = false;
      },
    });
  }

  return { submit, pending: mutation.isPending, rejection };
}
