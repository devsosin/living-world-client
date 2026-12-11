import type { QueryClient } from '@tanstack/react-query';
import type { RealtimeHandlers } from '@/application/ports';
import type { WorldEvent } from '@/domain/events';
import type { ConnectionStatus } from '@/domain/types';
import { SNAPSHOT_KEY } from './useSnapshot';

interface Deps {
  queryClient: QueryClient;
  /** Appends to the play log (`useEventSink`). */
  sink: (event: WorldEvent) => void;
  setConnection: (status: ConnectionStatus) => void;
}

/**
 * Query-cache adapter for the socket. Nothing is computed here: a confirmed event is logged and
 * the snapshot query is refetched, so movement/army/etc. on screen are the server's own values.
 * A pushed snapshot (resync) replaces the cache directly.
 */
export function createRealtimeHandlers({
  queryClient,
  sink,
  setConnection,
}: Deps): RealtimeHandlers {
  return {
    onEvent(event) {
      sink(event);
      void queryClient.invalidateQueries({ queryKey: SNAPSHOT_KEY });
    },
    onSnapshot(snapshot) {
      queryClient.setQueryData(SNAPSHOT_KEY, snapshot);
    },
    onStatus: setConnection,
  };
}
