import type { QueryClient } from '@tanstack/react-query';
import type { RealtimeHandlers } from '@/application/ports';
import type { WorldEvent } from '@/domain/events';
import { replaceNearby } from '@/domain/nearby';
import type { WorldSnapshot } from '@/domain/snapshot';
import type { ConnectionStatus } from '@/domain/types';
import { battleStore as defaultBattleStore, type BattleState } from '@/state/battleStore';
import type { StoreApi } from 'zustand/vanilla';
import { SNAPSHOT_KEY } from './useSnapshot';

interface Deps {
  queryClient: QueryClient;
  /** Appends to the play log (`useEventSink`). */
  sink: (event: WorldEvent) => void;
  setConnection: (status: ConnectionStatus) => void;
  battleStore?: Pick<StoreApi<BattleState>, 'getState'>;
  /** Quiet time before a burst of events becomes one snapshot refetch. */
  refetchDelayMs?: number;
}

export const SNAPSHOT_REFETCH_DELAY_MS = 200;

/**
 * Query-cache adapter for the socket. Nothing is computed here: a confirmed event is logged and
 * the snapshot query is refetched, so movement/army/etc. on screen are the server's own values.
 * A pushed snapshot (resync) replaces the cache directly.
 * Battle start/end events also feed the battle store; battle frames go only there (no seq).
 */
export function createRealtimeHandlers({
  queryClient,
  sink,
  setConnection,
  battleStore = defaultBattleStore,
  refetchDelayMs = SNAPSHOT_REFETCH_DELAY_MS,
}: Deps): RealtimeHandlers {
  let wasDown = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // A battle end sends a burst of events; one refetch after the burst is enough. `cancelRefetch:
  // false` keeps a request already in flight instead of aborting and resending it.
  const refetchSnapshot = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      void queryClient.invalidateQueries({ queryKey: SNAPSHOT_KEY }, { cancelRefetch: false });
    }, refetchDelayMs);
  };
  return {
    onEvent(event) {
      sink(event);
      if (event.kind === 'battle_started') battleStore.getState().startBattle(event.payload);
      if (event.kind === 'battle_ended') battleStore.getState().endBattle(event.payload);
      refetchSnapshot();
    },
    onSnapshot(snapshot) {
      queryClient.setQueryData(SNAPSHOT_KEY, snapshot);
    },
    onStatus(status) {
      // `nearby_updated` is not replayed: after a drop the snapshot is the way back to the truth.
      if (status === 'open' && wasDown) refetchSnapshot();
      wasDown = status === 'reconnecting';
      setConnection(status);
    },
    onNearby(nearby) {
      queryClient.setQueryData<WorldSnapshot | undefined>(SNAPSHOT_KEY, (s) =>
        s ? { ...s, nearby: replaceNearby(s.nearby, nearby) } : s,
      );
    },
    onBattle: (message) => battleStore.getState().receive(message),
  };
}
