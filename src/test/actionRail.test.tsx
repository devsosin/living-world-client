import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { createHandlers, mockWorld } from '@/infrastructure/mocks/handlers';
import { MockWorld } from '@/infrastructure/mocks/mockWorld';
import { server } from '@/infrastructure/mocks/server';
import { createWrapper } from '@/test/queryWrapper';
import { uiStore } from '@/state/uiStore';
import { ActionRail } from '@/ui/features/actions/ActionRail';
import { PlayLog } from '@/ui/features/play-log/PlayLog';
import { useEventSink } from '@/ui/hooks/useEventLog';

/** Stands in for the socket (client#2): forwards the mock server's confirmed events to the log. */
function EventFeed({ world }: { world: MockWorld }) {
  const sink = useEventSink();
  return (
    <button type="button" onClick={() => world.events.forEach(sink)}>
      이벤트 수신
    </button>
  );
}

function setup(world: MockWorld = mockWorld) {
  const { Wrapper, queryClient } = createWrapper();
  render(
    <>
      <PlayLog />
      <ActionRail />
      <EventFeed world={world} />
    </>,
    { wrapper: Wrapper },
  );
  return { queryClient };
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });

describe('ActionRail + PlayLog', () => {
  beforeEach(() => {
    mockWorld.reset();
    uiStore.setState({ railOpen: true });
  });
  afterEach(() => vi.restoreAllMocks());

  it('shows exactly the actions the server offers', async () => {
    setup();
    await screen.findByRole('button', { name: '이동' });
    const rail = screen.getByRole('region', { name: '행동' });
    const names = within(rail)
      .getAllByRole('button')
      .map((b) => b.textContent);
    expect(names).toEqual(['행동 접기 ▴', '이동', '전술 설정', '휴식']);
    expect(screen.queryByRole('button', { name: '이동 취소' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '편입' })).not.toBeInTheDocument();
  });

  it('plays move → encounter → enlist with buttons only; the log shows server text', async () => {
    const user = userEvent.setup();
    let nowMs = Date.now();
    const world = new MockWorld({ now: () => nowMs });
    server.use(...createHandlers(world));
    const { queryClient } = setup(world);

    await user.click(await screen.findByRole('button', { name: '이동' }));
    await user.click(screen.getByRole('button', { name: /북쪽 숲/ }));

    // Only after the server confirmed does the rail offer cancel instead of move.
    expect(await screen.findByRole('button', { name: '이동 취소' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '이동' })).not.toBeInTheDocument();

    // Time passes on the server; the next snapshot settles the arrival and the encounter.
    nowMs += 3_600_000;
    await queryClient.invalidateQueries({ queryKey: ['snapshot'] });
    await user.click(await screen.findByRole('button', { name: '편입' }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: '편입' })).not.toBeInTheDocument(),
    );

    await user.click(button('이벤트 수신'));
    const log = await screen.findByRole('log');
    expect(
      within(log)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      '이동이동을 시작했다.',
      '도착목적지에 도착했다.',
      '조우늑대와(과) 마주쳤다.',
      '편입늑대을(를) 부대에 편입했다.',
    ]);
  });

  it('sends one request when the same button is clicked twice quickly', async () => {
    const user = userEvent.setup();
    let posts = 0;
    server.use(
      http.post('/api/worlds/:id/actions', async () => {
        posts += 1;
        await delay(100); // still pending when the second click arrives
        return HttpResponse.json(
          { status: 'rejected', code: 'INVALID_ACTION', message: 'x', state_version: 1 },
          { status: 422 },
        );
      }),
    );
    setup();
    await user.click(await screen.findByRole('button', { name: '휴식' }));
    await user.click(button('휴식'));
    await screen.findByRole('alert');
    expect(posts).toBe(1);
  });

  it('shows the server reason when an action is rejected, without changing state', async () => {
    const user = userEvent.setup();
    server.use(
      http.post('/api/worlds/:id/actions', () =>
        HttpResponse.json(
          {
            status: 'rejected',
            code: 'STALE_STATE_VERSION',
            message: '상태가 달라졌습니다.',
            state_version: 9,
          },
          { status: 409 },
        ),
      ),
    );
    setup();
    await user.click(await screen.findByRole('button', { name: '휴식' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('상태가 달라졌습니다.');
    expect(mockWorld.events).toHaveLength(0);
  });

  it('hides while the server offers no actions and returns with the next candidates', async () => {
    const { queryClient } = setup();
    await screen.findByRole('button', { name: '휴식' });
    const real = mockWorld.snapshot();
    server.use(
      http.get('/api/worlds/:id/snapshot', () =>
        HttpResponse.json({ ...real, available_actions: [] }),
      ),
    );
    await queryClient.invalidateQueries({ queryKey: ['snapshot'] });
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: '행동' })).not.toBeInTheDocument(),
    );

    server.resetHandlers();
    await queryClient.invalidateQueries({ queryKey: ['snapshot'] });
    expect(await screen.findByRole('button', { name: '휴식' })).toBeInTheDocument();
  });

  it('collapses and expands, keyboard operable', async () => {
    const user = userEvent.setup();
    setup();
    await screen.findByRole('button', { name: '휴식' });
    const toggle = button(/행동 접기/);
    toggle.focus();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('button', { name: '휴식' })).not.toBeInTheDocument();
    expect(button(/행동 펼치기/)).toHaveAttribute('aria-expanded', 'false');
  });

  it('log shows an empty state, then confirmed events in order', async () => {
    const user = userEvent.setup();
    setup();
    expect(screen.getByText(/아직 기록이 없습니다/)).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: '휴식' }));
    await waitFor(() => expect(mockWorld.events.length).toBe(1));
    await user.click(button('이벤트 수신'));
    await user.click(button('이벤트 수신'));
    expect(within(screen.getByRole('log')).getAllByRole('listitem')).toHaveLength(1);
  });
});
