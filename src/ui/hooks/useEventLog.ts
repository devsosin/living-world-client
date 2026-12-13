import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { mergeEvents } from '@/domain/eventLog';
import type { WorldEvent } from '@/domain/events';
import { useApi } from './apiContext';
import { useSnapshot } from './useSnapshot';

export const EVENT_LOG_KEY = ['event-log'] as const;
const EMPTY: WorldEvent[] = [];

/** Server-confirmed events received so far. Filled only by the event stream, never by the UI. */
export function useEventLog(): WorldEvent[] {
  const { data } = useQuery({
    queryKey: EVENT_LOG_KEY,
    queryFn: () => EMPTY,
    enabled: false,
    initialData: EMPTY,
    staleTime: Infinity,
  });
  return data;
}

/** Entry point for the realtime adapter (`RealtimeHandlers.onEvent`, client#2). */
export function useEventSink(): (event: WorldEvent) => void {
  const queryClient = useQueryClient();
  return useCallback(
    (event) =>
      queryClient.setQueryData<WorldEvent[]>(EVENT_LOG_KEY, (log = EMPTY) =>
        mergeEvents(log, [event]),
      ),
    [queryClient],
  );
}

/** Past events fetched once at start (newest page). */
export const HISTORY_LIMIT = 50;

/**
 * Restores the play log after a reload: fetches the latest page once, after the first snapshot
 * (so the page reaches at least the snapshot's `seq`: no gap to the stream), and merges it by
 * `seq`. It never touches the socket's seq baseline; events that arrived in the meantime and
 * replays dedupe in `mergeEvents`. A failure leaves the log to the live stream.
 */
export function useEventHistory(): void {
  const api = useApi();
  const queryClient = useQueryClient();
  const { data: snapshot } = useSnapshot();
  const started = useRef(false);
  const ready = snapshot !== undefined;
  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    api
      .getEvents({ limit: HISTORY_LIMIT })
      .then((page) =>
        queryClient.setQueryData<WorldEvent[]>(EVENT_LOG_KEY, (log = EMPTY) =>
          mergeEvents(log, page.events),
        ),
      )
      .catch(() => {
        started.current = false;
      });
  }, [api, queryClient, ready]);
}
