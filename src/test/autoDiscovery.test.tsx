import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { WorldEvent } from '@/domain/events';
import { discoveryFixtures as fx } from '@/infrastructure/mocks/discovery';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { server } from '@/infrastructure/mocks/server';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { ActionRail } from '@/ui/features/actions/ActionRail';
import { WorldMap } from '@/ui/features/map/WorldMap';
import { PlayLog } from '@/ui/features/play-log/PlayLog';
import { SurroundingsPanel } from '@/ui/features/surroundings/SurroundingsPanel';
import { useEventSink } from '@/ui/hooks/useEventLog';
import { SNAPSHOT_KEY } from '@/ui/hooks/useSnapshot';

beforeAll(() => {
  const identity = { inverse: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) };
  Object.defineProperty(SVGElement.prototype, 'getScreenCTM', { value: () => identity });
});

function Feed() {
  const sink = useEventSink();
  return (
    <button type="button" onClick={() => mockWorld.events.forEach((e) => sink(e as WorldEvent))}>
      이벤트 수신
    </button>
  );
}

function setup() {
  const { Wrapper, queryClient } = createWrapper();
  render(
    <>
      <PlayLog />
      <SurroundingsPanel />
      <WorldMap />
      <ActionRail />
      <Feed />
    </>,
    { wrapper: Wrapper },
  );
  const refetch = () => act(() => queryClient.invalidateQueries({ queryKey: SNAPSHOT_KEY }));
  return { refetch };
}

describe('auto discovery (CLT-102): no look-around button, results only', () => {
  beforeEach(() => {
    mockWorld.reset();
    uiStore.setState({
      railOpen: false,
      seenSignIds: [],
      seenSpecialIds: [],
      signBaseline: null,
      seenHintKey: '',
    });
  });

  it('has no look-around control anywhere', async () => {
    setup();
    await screen.findByRole('region', { name: '주변' });
    expect(screen.queryByRole('button', { name: /살피|살펴/ })).not.toBeInTheDocument();
  });

  it('step 1 is a vague line in the panel and the log, with no arrow on the map', async () => {
    const user = userEvent.setup();
    const { refetch } = setup();
    await screen.findByRole('region', { name: '주변' });
    mockWorld.advanceDiscovery();
    await refetch();
    expect(await screen.findByTestId('exploration-hint')).toHaveTextContent(
      '이 근처에 누군가 다닌 흔적이 있는 듯하다',
    );
    expect(screen.queryByTestId('hint-arrow')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '이벤트 수신' }));
    const log = await screen.findByRole('log');
    expect(within(log).getByText(/이 근처에 누군가 다닌 흔적/)).toBeInTheDocument();
    expect(within(log).getByText('낌새')).toBeInTheDocument();
  });

  it('step 2 shows the bearing in words and a dotted arrow on the map; no numbers', async () => {
    const { refetch } = setup();
    await screen.findByRole('region', { name: '주변' });
    mockWorld.advanceDiscovery();
    mockWorld.advanceDiscovery();
    await refetch();
    const hint = await screen.findByTestId('exploration-hint');
    expect(hint).toHaveTextContent('북동쪽 어딘가에 흔적이 있는 듯하다');
    expect(hint.textContent).not.toMatch(/\d/);
    expect(await screen.findByTestId('hint-arrow')).toHaveAttribute(
      'aria-label',
      '북동쪽 어딘가에 흔적',
    );
  });

  it('the revealed trace shows with a ● until seen, fades in, and the log marks the line', async () => {
    const user = userEvent.setup();
    const { refetch } = setup();
    await screen.findByRole('region', { name: '주변' });
    for (let i = 0; i < 3; i++) mockWorld.advanceDiscovery();
    await refetch();
    expect(screen.queryByTestId('exploration-hint')).not.toBeInTheDocument();
    expect(await screen.findByTestId('nearby-dot')).toBeInTheDocument();
    // The fresh row carries the mark and the fade class; opening it clears the mark.
    const row = (await screen.findAllByRole('button', { name: /발자국.*새로 드러남/ }))[0]!;
    expect(row.closest('li')).toHaveClass('sign-fade-in');
    await user.click(row);
    expect(screen.queryByTestId('nearby-dot')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '이벤트 수신' }));
    const discovered = document.querySelector('[data-discovered]');
    expect(discovered).toHaveTextContent('북동쪽에서 발자국이 눈에 띈다.');
  });

  it('runs the whole flow: hint → trace → special action → 3 clues → entrance offered', async () => {
    const user = userEvent.setup();
    const { refetch } = setup();
    await screen.findByRole('region', { name: '주변' });
    for (let i = 0; i < 4; i++) mockWorld.advanceDiscovery();
    await refetch();
    for (let clue = 1; clue <= 3; clue++) {
      const toggle = await screen.findByRole('button', { name: /행동 (펼치기|접기)/ });
      if (toggle.getAttribute('aria-expanded') === 'false') await user.click(toggle);
      await user.click(await screen.findByRole('button', { name: /발자국을 따라 조사한다/ }));
      await waitFor(() => expect(mockWorld.snapshot().state_version).toBeGreaterThan(clue));
      await refetch();
      if (clue < 3) await screen.findByRole('button', { name: /발자국을 따라 조사한다/ });
    }
    expect(await screen.findByRole('button', { name: /숨은 입구로 들어간다/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '이벤트 수신' }));
    expect(within(await screen.findByRole('log')).getByText('단서 3/3')).toBeInTheDocument();
    expect(mockWorld.snapshot().available_actions).toContain('enter_dungeon');
  });

  it('shows a red marker for an engageable monster and not for the others', async () => {
    server.use(
      http.get('/api/worlds/:id/snapshot', () =>
        HttpResponse.json({ ...mockWorld.snapshot(), nearby: fx.nearbyEngageable }),
      ),
    );
    setup();
    const near = await screen.findByRole('button', { name: /고블린 무리.*전투 가능/ });
    expect(within(near).getByText('▲ 전투 가능')).toBeInTheDocument();
    expect(screen.getAllByText('▲ 전투 가능')).toHaveLength(1);
  });

  it('an older server or mock with no exploration block does not break the panel or the map', async () => {
    setup();
    expect(await screen.findByRole('region', { name: '주변' })).toBeInTheDocument();
    expect(screen.queryByTestId('exploration-hint')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hint-arrow')).not.toBeInTheDocument();
  });
});
