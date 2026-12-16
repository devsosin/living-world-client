import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { mergeEvents } from '@/domain/eventLog';
import type { WorldEvent } from '@/domain/events';
import { useApi } from './apiContext';
import { EVENT_LOG_KEY, HISTORY_LIMIT } from './useEventLog';
import { useUiStore } from './useUiStore';

/**
 * Late AI texts arrive live as `staging_updated` events (applied in `mergeEvents`). This is only
 * the fallback for texts missed while the socket was down (a snapshot resync does not replay
 * events): when the connection comes back, re-read the newest event page once. `mergeEvents`
 * overwrites by `seq`, so the stored `staging` replaces the template. Read-only; a failure keeps
 * what the log has.
 */
export function useStagingRefresh(): void {
  const api = useApi();
  const queryClient = useQueryClient();
  const status = useUiStore((s) => s.connection);
  const wasDown = useRef(false);
  useEffect(() => {
    if (status === 'reconnecting') {
      wasDown.current = true;
      return;
    }
    if (status !== 'open' || !wasDown.current) return;
    wasDown.current = false;
    api
      .getEvents({ limit: HISTORY_LIMIT })
      .then((page) =>
        queryClient.setQueryData<WorldEvent[]>(EVENT_LOG_KEY, (cur = []) =>
          mergeEvents(cur, page.events),
        ),
      )
      .catch(() => undefined);
  }, [api, queryClient, status]);
}
