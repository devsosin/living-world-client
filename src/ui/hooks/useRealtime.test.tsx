import { act, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { RealtimeHandlers, RealtimePort } from '@/application/ports';
import type { WorldEvent } from '@/domain/events';
import { createWrapper } from '@/test/queryWrapper';
import { uiStore } from '@/state/uiStore';
import { RealtimeContext } from './realtimeContext';
import { EVENT_LOG_KEY } from './useEventLog';
import { useRealtime } from './useRealtime';
import { SNAPSHOT_KEY } from './useSnapshot';
import { ConnectionBadge } from '@/ui/features/game-screen/ConnectionBadge';

function Probe() {
  useRealtime();
  return <ConnectionBadge />;
}

function setup() {
  const { Wrapper, queryClient } = createWrapper();
  let handlers!: RealtimeHandlers;
  const port = {
    connect: vi.fn(),
    close: vi.fn(),
    seed: vi.fn(),
    resumeFrom: null,
  } satisfies RealtimePort;
  const factory = (h: RealtimeHandlers) => {
    handlers = h;
    return port;
  };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Wrapper>
      <RealtimeContext value={factory}>{children}</RealtimeContext>
    </Wrapper>
  );
  const view = render(<Probe />, { wrapper });
  return { queryClient, port, view, handlers: () => handlers };
}

const event = {
  seq: 1,
  kind: 'move_completed',
  payload: { location: 'gate' },
  state_version: 99,
  text: 'arrived',
} as WorldEvent;

beforeEach(() => uiStore.setState({ connection: 'idle' }));

describe('useRealtime', () => {
  it('connects, seeds the baseline from the loaded snapshot, closes on unmount', async () => {
    const { port, view, queryClient } = setup();
    expect(port.connect).toHaveBeenCalledOnce();
    await waitFor(() => expect(port.seed).toHaveBeenCalled());
    const snap = queryClient.getQueryData<{ seq: number; state_version: number }>(SNAPSHOT_KEY);
    expect(port.seed).toHaveBeenLastCalledWith(snap);
    view.unmount();
    expect(port.close).toHaveBeenCalledOnce();
  });

  it('seeds only once: a refetched snapshot must not overtake events still in flight', async () => {
    const { port, queryClient } = setup();
    await waitFor(() => expect(port.seed).toHaveBeenCalledOnce());
    await queryClient.refetchQueries({ queryKey: SNAPSHOT_KEY });
    await queryClient.refetchQueries({ queryKey: SNAPSHOT_KEY });
    expect(port.seed).toHaveBeenCalledOnce();
  });

  it('logs a confirmed event and invalidates the snapshot query', async () => {
    const { handlers, queryClient } = setup();
    await waitFor(() => expect(queryClient.getQueryData(SNAPSHOT_KEY)).toBeDefined());
    const spy = vi.spyOn(queryClient, 'invalidateQueries');
    act(() => handlers().onEvent(event));
    expect(queryClient.getQueryData<WorldEvent[]>(EVENT_LOG_KEY)).toEqual([event]);
    // Coalesced: the refetch follows the quiet period, not each event.
    await waitFor(() =>
      expect(spy).toHaveBeenCalledWith({ queryKey: SNAPSHOT_KEY }, { cancelRefetch: false }),
    );
  });

  it('writes a pushed snapshot into the cache', async () => {
    const { handlers, queryClient } = setup();
    await waitFor(() => expect(queryClient.getQueryData(SNAPSHOT_KEY)).toBeDefined());
    const current = queryClient.getQueryData<{ seq: number }>(SNAPSHOT_KEY)!;
    act(() => handlers().onSnapshot({ ...current, seq: 77 } as never));
    expect(queryClient.getQueryData<{ seq: number }>(SNAPSHOT_KEY)?.seq).toBe(77);
  });

  it('shows the connection badge only while not open', () => {
    const { handlers } = setup();
    expect(screen.queryByRole('status')).toBeNull();
    act(() => handlers().onStatus('reconnecting'));
    expect(screen.getByRole('status')).toHaveTextContent('다시 연결 중');
    act(() => handlers().onStatus('closed'));
    expect(screen.getByRole('status')).toHaveTextContent('끊겼습니다');
    act(() => handlers().onStatus('open'));
    expect(screen.queryByRole('status')).toBeNull();
  });
});
