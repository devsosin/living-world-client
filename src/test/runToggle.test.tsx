import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WorldEvent } from '@/domain/events';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import chiefAction from '@/infrastructure/mocks/world/fixtures/event_chief_action.json';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { ActionRail } from '@/ui/features/actions/ActionRail';
import { CharacterPanel } from '@/ui/features/character/CharacterPanel';
import { StatusBar } from '@/ui/features/character/StatusBar';
import { WorldMap } from '@/ui/features/map/WorldMap';
import { WorldNews } from '@/ui/features/world-news/WorldNews';
import { EVENT_LOG_KEY } from '@/ui/hooks/useEventLog';
import { SNAPSHOT_KEY } from '@/ui/hooks/useSnapshot';

beforeAll(() => {
  const identity = { inverse: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) };
  Object.defineProperty(SVGElement.prototype, 'getScreenCTM', { value: () => identity });
});

function setup(ui: React.ReactNode) {
  const { Wrapper, queryClient } = createWrapper();
  render(ui, { wrapper: Wrapper });
  return { queryClient };
}

const startMove = () =>
  mockWorld.submit({
    action_id: 'move_to_point',
    target: { x: 36, y: 74 },
    expected_state_version: mockWorld.snapshot().state_version,
    idempotency_key: `run-${Math.random()}`,
  });

describe('run toggle (CLT-27)', () => {
  beforeEach(() => {
    mockWorld.reset();
    uiStore.setState({ railOpen: true });
  });

  it('the stamina bar sits next to HP/MP in the character panel and the status bar', async () => {
    setup(
      <>
        <CharacterPanel />
        <StatusBar />
      </>,
    );
    const meter = await screen.findByRole('meter', { name: '스태미나' });
    expect(meter).toHaveAttribute('aria-valuenow', '80');
    expect(screen.getByLabelText('스태미나', { selector: 'span' })).toHaveTextContent('80/100');
  });

  it('is offered only while moving; the rail button sends set_move_mode and the mode changes after the server confirms', async () => {
    const { queryClient } = setup(
      <>
        <ActionRail />
        <CharacterPanel />
      </>,
    );
    await screen.findByRole('button', { name: '이동' });
    expect(screen.queryByRole('button', { name: '달리기로 전환' })).toBeNull();
    expect(screen.queryByLabelText('이동 수단')).toBeNull();

    startMove();
    await act(() => queryClient.invalidateQueries({ queryKey: SNAPSHOT_KEY }));
    const group = await screen.findByLabelText('이동 수단');
    expect(group).toHaveTextContent('걷기 중');

    const rail = within(screen.getByRole('region', { name: '행동' }));
    await userEvent.click(rail.getByRole('button', { name: '달리기로 전환' }));
    await waitFor(() => expect(mockWorld.snapshot().movement?.mode).toBe('run'));
    expect(await screen.findByLabelText('이동 수단')).toHaveTextContent('달리기 중');
    expect(screen.getByLabelText('이동 수단')).toHaveTextContent('흔적을 놓치기 쉽습니다');
    expect(screen.getByLabelText('이동 수단')).toHaveTextContent('스태미나가 떨어지면 걷기로 바뀜');
    expect(
      within(screen.getByRole('region', { name: '행동' })).getByRole('button', {
        name: '걷기로 전환',
      }),
    ).toBeInTheDocument();
  });

  it('on a phone the toggle shows once: the character panel hides its copy below lg', async () => {
    const { queryClient } = setup(
      <>
        <StatusBar />
        <CharacterPanel />
      </>,
    );
    await screen.findByLabelText('스태미나', { selector: 'span' });
    startMove();
    await act(() => queryClient.invalidateQueries({ queryKey: SNAPSHOT_KEY }));
    await waitFor(() => expect(screen.getAllByLabelText('이동 수단')).toHaveLength(2));
    const [bar, panel] = screen.getAllByLabelText('이동 수단');
    expect(bar).not.toHaveClass('max-lg:hidden');
    expect(panel).toHaveClass('max-lg:hidden');
  });

  it('the move picker previews both modes and sends the chosen mode', async () => {
    setup(<WorldMap />);
    const map = await screen.findByRole('group', { name: '월드 지도' });
    fireEvent.click(map, { clientX: 36, clientY: 74 });
    const run = await screen.findByRole('button', { name: /^달리기 게임/ });
    const walk = screen.getByRole('button', { name: /^걷기 게임/ });
    expect(walk).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(run);
    expect(run).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/흔적을 놓치기 쉽습니다/)).toBeInTheDocument();
    const confirm = screen.getByRole('button', { name: '이동 확인' });
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);
    await waitFor(() => expect(mockWorld.snapshot().movement?.mode).toBe('run'));
  });

  it('shows chief_action as a news line (세계 소식)', async () => {
    const { queryClient } = setup(<WorldNews />);
    await screen.findByRole('list', { name: '사건' });
    queryClient.setQueryData(EVENT_LOG_KEY, [chiefAction as unknown as WorldEvent]);
    const news = await screen.findByRole('list', { name: '최근 소식' });
    expect(news).toHaveTextContent('붉은엄니 부족이 북쪽 숲 지대로 정찰대를 보냈다.');
    expect(news).toHaveTextContent('움직임');
  });
});
