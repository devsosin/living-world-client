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
    expect(names).toEqual(['이동', '휴식', '상점', '행동 ▾']); // the shop button sits beside the toggle
    expect(screen.queryByRole('button', { name: '이동 취소' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '편입' })).not.toBeInTheDocument();
  });

  it('keeps the shop button reachable while the action panel is collapsed', async () => {
    uiStore.setState({ railOpen: false });
    setup();
    expect(await screen.findByRole('button', { name: '상점' })).toBeVisible();
    expect(screen.queryByRole('button', { name: '이동' })).not.toBeInTheDocument();
  });

  it('plays move → encounter → capture with buttons only; the log shows server text', async () => {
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
    await screen.findByRole('button', { name: '이동' });
    world.captureEncounter(); // the battle's capture, settled by the server

    await user.click(button('이벤트 수신'));
    const log = await screen.findByRole('log');
    expect(
      within(log)
        .getAllByRole('listitem')
        .map((li) => li.textContent)
        .filter((text) => !text?.startsWith('·여정')), // travel narration, see nearbyContract.test.ts
    ).toEqual([
      '이동북쪽 숲으로 향한다.',
      '도착북쪽 숲에 도착했다.',
      '조우늑대와 마주쳤다.',
      '편입늑대를 부대에 편입했다.',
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

describe('ActionRail on a bare point (CLT-14)', () => {
  beforeEach(() => {
    mockWorld.reset();
    uiStore.setState({ railOpen: true, mobileTab: 'play' });
  });

  it('stays available with shortcuts to the map and army tabs when only point move and tactic are offered', async () => {
    const user = userEvent.setup();
    const real = mockWorld.snapshot();
    server.use(
      http.get('/api/worlds/:id/snapshot', () =>
        HttpResponse.json({
          ...real,
          character: { ...real.character, position: { type: 'at_point', point: { x: 30, y: 69 } } },
          available_actions: ['move_to_point', 'set_tactic'],
        }),
      ),
    );
    setup();
    const rail = await screen.findByRole('region', { name: '행동' });
    expect(
      within(rail)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['지도에서 이동', '전술 설정', '행동 ▾']);

    await user.click(within(rail).getByRole('button', { name: '지도에서 이동' }));
    expect(uiStore.getState().mobileTab).toBe('map');
  });
});
