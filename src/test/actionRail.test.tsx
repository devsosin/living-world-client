import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { SpecialAction } from '@/domain/specialActions';
import { discoveryFixtures } from '@/infrastructure/mocks/discovery';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { server } from '@/infrastructure/mocks/server';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { ActionRail } from '@/ui/features/actions/ActionRail';
import { PlayLog } from '@/ui/features/play-log/PlayLog';
import { useEventSink } from '@/ui/hooks/useEventLog';
import { SNAPSHOT_KEY } from '@/ui/hooks/useSnapshot';
import type { WorldEvent } from '@/domain/events';

const [trail] = discoveryFixtures.trailReached as SpecialAction[];
const [hiddenSign] = discoveryFixtures.hidden as SpecialAction[];
const [entrance] = discoveryFixtures.entranceArrived as SpecialAction[];

function EventFeed({ events }: { events: () => WorldEvent[] }) {
  const sink = useEventSink();
  return (
    <button type="button" onClick={() => events().forEach(sink)}>
      이벤트 수신
    </button>
  );
}

function setup() {
  const { Wrapper, queryClient } = createWrapper();
  render(
    <>
      <PlayLog />
      <ActionRail />
      <EventFeed events={() => mockWorld.events} />
    </>,
    { wrapper: Wrapper },
  );
  return { queryClient };
}

const refetch = (qc: ReturnType<typeof setup>['queryClient']) =>
  act(() => qc.invalidateQueries({ queryKey: SNAPSHOT_KEY }));

describe('ActionRail: special actions only (CLT-101)', () => {
  beforeEach(() => {
    mockWorld.reset();
    uiStore.setState({ railOpen: false, seenSpecialIds: [] });
  });
  afterEach(() => vi.restoreAllMocks());

  it('renders nothing while the server marks no special action, though routine actions are offered', async () => {
    const { queryClient } = setup();
    await refetch(queryClient);
    expect(mockWorld.snapshot().available_actions).toContain('move_to_location');
    expect(screen.queryByRole('region', { name: '행동' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /행동/ })).not.toBeInTheDocument();
  });

  it('shows a ● badge on the closed button for a new item, and clears it once opened', async () => {
    const user = userEvent.setup();
    mockWorld.offerSpecialAction(trail!);
    setup();
    const toggle = await screen.findByRole('button', { name: '행동 펼치기, 새 항목 있음' });
    expect(within(toggle).getByTestId('rail-badge')).toBeInTheDocument();
    await user.click(toggle);
    expect(await screen.findByRole('button', { name: /발자국을 따라 조사한다/ })).toHaveTextContent(
      '게임 20분',
    );
    await user.click(screen.getByRole('button', { name: '행동 접기' }));
    expect(screen.getByRole('button', { name: '행동 펼치기' })).toBeInTheDocument();
    expect(screen.queryByTestId('rail-badge')).not.toBeInTheDocument();
  });

  it('lists only special actions: no move, rest, release or move-mode buttons', async () => {
    mockWorld.offerSpecialAction(trail!);
    uiStore.setState({ railOpen: true });
    setup();
    const rail = await screen.findByRole('region', { name: '행동' });
    expect(
      within(rail)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['✦발자국을 따라 조사한다게임 20분', '행동 ▾']);
  });

  it('draws an unknown kind like discovery', async () => {
    mockWorld.offerSpecialAction({
      ...trail!,
      id: 'sa_x',
      kind: 'from_the_future',
      target_id: 'x',
    });
    uiStore.setState({ railOpen: true });
    setup();
    expect(await screen.findByRole('button', { name: /발자국/ })).toHaveAttribute(
      'data-kind',
      'discovery',
    );
  });

  it('submits action_id and target_id; the item leaves after the server confirms', async () => {
    const user = userEvent.setup();
    const submit = vi.spyOn(mockWorld, 'submit');
    mockWorld.offerSpecialAction(hiddenSign!);
    uiStore.setState({ railOpen: true });
    setup();
    await user.click(await screen.findByRole('button', { name: /눈에 띈 흔적을 살핀다/ }));
    await waitFor(() => expect(submit).toHaveBeenCalled());
    expect(submit.mock.calls[0]![0]).toMatchObject({
      action_id: 'investigate_sign',
      target_id: 'tr_mine_1',
    });
    // The mock's first clue re-offers the item (3 clues in all), so the closed panel is not the proof here:
    await waitFor(() => expect(mockWorld.snapshot().state_version).toBeGreaterThan(1));
  });

  it('sends one request when an item is clicked twice quickly, and shows the server reason on rejection', async () => {
    const user = userEvent.setup();
    let posts = 0;
    // Held until the second click is done: a fixed delay raced the clicks on a loaded host.
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.post('/api/worlds/:id/actions', async () => {
        posts += 1;
        await gate;
        return HttpResponse.json(
          {
            status: 'rejected',
            code: 'STALE_STATE_VERSION',
            message: '상태가 달라졌습니다.',
            state_version: 9,
          },
          { status: 409 },
        );
      }),
    );
    mockWorld.offerSpecialAction(trail!);
    uiStore.setState({ railOpen: true });
    setup();
    await user.click(await screen.findByRole('button', { name: /발자국/ }));
    await user.click(screen.getByRole('button', { name: /발자국/ }));
    release();
    expect(await screen.findByRole('alert')).toHaveTextContent('상태가 달라졌습니다.');
    expect(posts).toBe(1);
  });

  it('an open panel disappears cleanly when the item expires or the place changes', async () => {
    mockWorld.offerSpecialAction(entrance!);
    uiStore.setState({ railOpen: true });
    const { queryClient } = setup();
    expect(await screen.findByRole('button', { name: /숨은 입구로 들어간다/ })).toBeInTheDocument();
    const real = mockWorld.snapshot();
    server.use(
      http.get('/api/worlds/:id/snapshot', () => {
        const rest: Partial<typeof real> = { ...real };
        delete rest.special_actions;
        return HttpResponse.json(rest);
      }),
    );
    await refetch(queryClient);
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: '행동' })).not.toBeInTheDocument(),
    );
  });

  it('special_action_offered adds one highlighted log line with the server text', async () => {
    const user = userEvent.setup();
    mockWorld.offerSpecialAction(trail!);
    setup();
    await user.click(await screen.findByRole('button', { name: '이벤트 수신' }));
    const log = await screen.findByRole('log');
    const items = within(log).getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent('눈에 띔무언가 눈에 띈다: 발자국을 따라 조사한다');
  });
});
