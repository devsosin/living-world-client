import { useQueryClient } from '@tanstack/react-query';
import { use, useEffect, useRef } from 'react';
import type { RealtimePort } from '@/application/ports';
import { uiStore } from '@/state/uiStore';
import { createRealtimeHandlers } from './realtimeHandlers';
import { RealtimeContext } from './realtimeContext';
import { useEventSink } from './useEventLog';
import { useSnapshot } from './useSnapshot';

/**
 * Runs the socket for the lifetime of the screen: events → play log + snapshot refetch,
 * status → ui store, and the first loaded snapshot seeds the socket's seq baseline.
 *
 * Only the first one: after that the baseline moves with the events themselves. Re-seeding on
 * every refetch (each event triggers one) can overtake an event still in flight, e.g. the server
 * starts a battle right after the encounter, the refetch already reports it, and the real
 * `battle_started` is then dropped as a replay, so the battle screen never opens.
 */
export function useRealtime(): { reconnect: () => void } {
  const factory = use(RealtimeContext);
  const queryClient = useQueryClient();
  const sink = useEventSink();
  const { data: snapshot } = useSnapshot();
  const port = useRef<RealtimePort | null>(null);
  const seeded = useRef(false);

  useEffect(() => {
    if (!factory) return;
    const socket = factory(
      createRealtimeHandlers({
        queryClient,
        sink,
        setConnection: uiStore.getState().setConnection,
      }),
    );
    port.current = socket;
    if (snapshot) {
      socket.seed(snapshot);
      seeded.current = true;
    }
    socket.connect();
    return () => {
      socket.close();
      port.current = null;
    };
    // The socket must outlive snapshot refetches; the seeding effect below feeds it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [factory, queryClient, sink]);

  useEffect(() => {
    if (snapshot && !seeded.current && port.current) {
      port.current.seed(snapshot);
      seeded.current = true;
    }
  }, [snapshot]);

  // After `replaced` the socket is stopped; connecting again resumes and displaces the other tab.
  return { reconnect: () => port.current?.connect() };
}
