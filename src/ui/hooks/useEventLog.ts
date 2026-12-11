import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { mergeEvents } from '@/domain/eventLog';
import type { WorldEvent } from '@/domain/events';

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
