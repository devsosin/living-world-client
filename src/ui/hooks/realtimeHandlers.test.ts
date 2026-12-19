import type { WorldEvent } from '@/domain/events';
import { QueryClient } from '@tanstack/react-query';
import type { Nearby } from '@/domain/nearby';
import type { WorldSnapshot } from '@/domain/snapshot';
import type { ChatMessage } from '@/domain/chat';
import { chatStore } from '@/state/chatStore';
import { createRealtimeHandlers } from './realtimeHandlers';
import { ALL_CHAT, chatKey } from './useChat';
import { SNAPSHOT_KEY } from './useSnapshot';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup(refetchDelayMs?: number) {
  const queryClient = new QueryClient();
  const snapshot = {
    seq: 7,
    state_version: 17,
    nearby: { radius_km: 3.5, entries: [], as_of_seconds: 1000 },
  } as unknown as WorldSnapshot;
  queryClient.setQueryData(SNAPSHOT_KEY, snapshot);
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  const handlers = createRealtimeHandlers({
    queryClient,
    sink: vi.fn(),
    setConnection: vi.fn(),
    refetchDelayMs,
  });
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
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: SNAPSHOT_KEY }, expect.anything());
    vi.advanceTimersByTime(300);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: SNAPSHOT_KEY }, { cancelRefetch: false });
  });
});

describe('realtime handlers: snapshot refetch coalescing', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const event = (seq: number) => ({ seq, kind: 'unit_grew', payload: {} }) as unknown as WorldEvent;

  it('turns a burst of events into one refetch, after the burst', () => {
    const { handlers, invalidate } = setup(200);
    for (let i = 1; i <= 17; i++) {
      handlers.onEvent(event(i));
      vi.advanceTimersByTime(10);
    }
    expect(invalidate).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: SNAPSHOT_KEY }, { cancelRefetch: false });
  });

  it('refetches again for a later burst', () => {
    const { handlers, invalidate } = setup(200);
    handlers.onEvent(event(1));
    vi.advanceTimersByTime(200);
    handlers.onEvent(event(2));
    handlers.onEvent(event(3));
    vi.advanceTimersByTime(200);
    expect(invalidate).toHaveBeenCalledTimes(2);
  });
});

describe('realtime handlers: chat_message', () => {
  const message = (id: number, channel: ChatMessage['channel'] = 'region'): ChatMessage => ({
    id,
    channel,
    sender: { character_id: 11, name: '미라' },
    text: `t${id}`,
    sent_at_ms: id,
  });

  beforeEach(() => chatStore.setState(chatStore.getInitialState()));

  it('extends the list on screen, caps it, and counts the line unread', () => {
    const { queryClient, handlers, invalidate } = setup();
    const first = Array.from({ length: 200 }, (_, i) => message(i + 1));
    queryClient.setQueryData(chatKey('region'), first);
    handlers.onChat!(message(201));
    const after = queryClient.getQueryData<ChatMessage[]>(chatKey('region'))!;
    expect(after).toHaveLength(200);
    expect(after[0]!.id).toBe(2);
    expect(after.at(-1)!.id).toBe(201);
    expect(chatStore.getState().unread.region).toBe(1);
    // A chat line is not a world event: no snapshot refetch, no play-log entry.
    vi.advanceTimersByTime(1000);
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('keeps the same array for a replayed line, and leaves a channel never opened to its first fetch', () => {
    const { queryClient, handlers } = setup();
    const list = [message(1)];
    queryClient.setQueryData(chatKey('region'), list);
    handlers.onChat!(message(1));
    expect(queryClient.getQueryData(chatKey('region'))).toBe(list);
    handlers.onChat!(message(2, 'party'));
    expect(queryClient.getQueryData(chatKey('party'))).toBeUndefined();
    expect(chatStore.getState().unread.party).toBe(1);
  });

  it('is read at once while that channel is on screen', () => {
    const { handlers } = setup();
    chatStore.getState().setVisible(true);
    handlers.onChat!(message(1));
    handlers.onChat!(message(2, 'party'));
    expect(chatStore.getState().unread).toEqual({ region: 0, party: 1 });
  });

  it('fetches the open lists again after a reconnect (nothing is replayed)', () => {
    const { handlers, invalidate } = setup();
    handlers.onStatus('open');
    handlers.onStatus('reconnecting');
    handlers.onStatus('open');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ALL_CHAT });
  });
});
