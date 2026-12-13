import { QueryClient } from '@tanstack/react-query';
import type { Nearby } from '@/domain/nearby';
import type { WorldSnapshot } from '@/domain/snapshot';
import { createRealtimeHandlers } from './realtimeHandlers';
import { SNAPSHOT_KEY } from './useSnapshot';

function setup() {
  const queryClient = new QueryClient();
  const snapshot = {
    seq: 7,
    state_version: 17,
    nearby: { radius_km: 3.5, entries: [], as_of_seconds: 1000 },
  } as unknown as WorldSnapshot;
  queryClient.setQueryData(SNAPSHOT_KEY, snapshot);
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  const handlers = createRealtimeHandlers({ queryClient, sink: vi.fn(), setConnection: vi.fn() });
  return { queryClient, snapshot, invalidate, handlers };
}

const list = (as_of_seconds: number): Nearby => ({ radius_km: 3.5, entries: [], as_of_seconds });

describe('realtime handlers: nearby_updated', () => {
  it('replaces nearby in the cached snapshot without touching seq or state_version', () => {
    const { queryClient, snapshot, handlers, invalidate } = setup();
    handlers.onNearby!(list(snapshot.nearby!.as_of_seconds + 600));
    const after = queryClient.getQueryData<WorldSnapshot>(SNAPSHOT_KEY)!;
    expect(after.nearby!.as_of_seconds).toBe(1600);
    expect(after.seq).toBe(snapshot.seq);
    expect(after.state_version).toBe(snapshot.state_version);
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('ignores a stale list and does nothing before the first snapshot', () => {
    const { queryClient, snapshot, handlers } = setup();
    handlers.onNearby!(list(snapshot.nearby!.as_of_seconds - 1));
    expect(queryClient.getQueryData<WorldSnapshot>(SNAPSHOT_KEY)!.nearby).toEqual(snapshot.nearby);
    const empty = new QueryClient();
    createRealtimeHandlers({ queryClient: empty, sink: vi.fn(), setConnection: vi.fn() }).onNearby!(
      list(1),
    );
    expect(empty.getQueryData(SNAPSHOT_KEY)).toBeUndefined();
  });

  it('refetches the snapshot when the socket comes back (nearby is not replayed)', () => {
    const { handlers, invalidate } = setup();
    handlers.onStatus('open');
    expect(invalidate).not.toHaveBeenCalled(); // first connect
    handlers.onStatus('reconnecting');
    handlers.onStatus('open');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: SNAPSHOT_KEY });
  });
});
