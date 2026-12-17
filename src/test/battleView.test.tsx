import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act } from 'react';
import type { BattleEnd } from '@/domain/battle';
import { BattleStream } from '@/infrastructure/mocks/battle/BattleStream';
import { MockBattle } from '@/infrastructure/mocks/battle/MockBattle';
import { battleFixtures } from '@/infrastructure/mocks/battle/fixtures';
import { resetWithSpecialAction } from '@/test/specialRail';
import { battleStore } from '@/state/battleStore';
import { createWrapper } from '@/test/queryWrapper';
import { createRealtimeHandlers } from '@/ui/hooks/realtimeHandlers';
import { AppShell } from '@/ui/layout/AppShell';
import { uiStore } from '@/state/uiStore';

function setup() {
  resetWithSpecialAction(); // the rail shows only special actions
  const { Wrapper, queryClient } = createWrapper();
  render(<AppShell />, { wrapper: Wrapper });
  const handlers = createRealtimeHandlers({ queryClient, sink: () => {}, setConnection: () => {} });
  const stream = new BattleStream({ handlers, battle: new MockBattle(7, 1) });
  return { stream, handlers };
}

/** Starts the mock battle without its timer; ticks are driven by hand. */
function begin(stream: BattleStream) {
  act(() => {
    stream.start();
    stream.stop();
  });
}
const tick = (stream: BattleStream, n = 1) =>
  act(() => {
    for (let i = 0; i < n && !stream.battle.ended; i++) stream.tick();
  });

describe('battle view', () => {
  it('shows the world screen with its action rail until a battle starts', async () => {
    setup();
    expect(await screen.findByRole('region', { name: '행동' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '전투 화면' })).toBeNull();
  });

  it("sizes the field's box by the map's aspect ratio (CLT-120)", async () => {
    const { stream } = setup();
    await screen.findByRole('region', { name: '행동' });
    begin(stream);
    const { width, height } = battleStore.getState().start!.map;
    expect(screen.getByTestId('battle-field-box').style.getPropertyValue('--field-ar')).toBe(
      `${width} / ${height}`,
    );
  });

  it('switches to the battle screen on start, hides the rail, and waits for frames', async () => {
    const { stream } = setup();
    await screen.findByRole('region', { name: '행동' });
    begin(stream);
    const view = screen.getByRole('region', { name: '전투 화면' });
    expect(screen.queryByRole('region', { name: '행동' })).toBeNull();
    expect(screen.queryByRole('region', { name: '캐릭터' })).toBeNull();
    expect(within(view).getByText('전투 준비 중…', { selector: 'strong' })).toBeInTheDocument();
  });

  it('renders units, HP, the flee zone and the timer from the frames', () => {
    const { stream } = setup();
    begin(stream);
    tick(stream, 3);
    const player = screen.getByTestId('unit-1');
    const wolf = screen.getByTestId('unit-2');
    expect(player).toHaveAttribute('data-side', 'allied');
    expect(wolf).toHaveAttribute('data-side', 'hostile');
    expect(screen.getByTestId('flee-zone')).toBeInTheDocument();
    expect(screen.getByRole('meter', { name: 'HP' })).toHaveAttribute('aria-valuemax', '60');
    expect(screen.getByRole('progressbar', { name: '틱 상한까지' })).toHaveAttribute(
      'aria-valuenow',
      '3',
    );
    expect(screen.getByText(/남은 시간/)).toHaveTextContent('29.4초');
    expect(screen.getByRole('list', { name: '유닛 상태' })).toHaveTextContent('아군 나: HP 60/60');
    expect(screen.getByRole('log', { name: '전투 기록' })).toBeInTheDocument();
  });

  it('does not invent an outcome when frames stop; the result comes only from the server', () => {
    const { stream } = setup();
    begin(stream);
    tick(stream, 5);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('region', { name: '전투 화면' })).toBeInTheDocument();
  });

  it('shows the result after battle_ended, and returns to the world on dismiss', async () => {
    const { stream } = setup();
    await screen.findByRole('region', { name: '행동' });
    begin(stream);
    tick(stream, 200);
    expect(stream.battle.ended).toBe(true);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent(/승리|패배|무승부|도주/);
    await userEvent.click(within(dialog).getByRole('button', { name: '확인' }));
    expect(screen.queryByRole('region', { name: '전투 화면' })).toBeNull();
    expect(await screen.findByRole('region', { name: '행동' })).toBeInTheDocument();
  });

  it('lists tamed monsters and a defeat summary from the end event', () => {
    const { handlers } = setup();
    const end = battleFixtures.endedTamed.payload as unknown as BattleEnd;
    act(() => {
      handlers.onEvent({
        seq: 1,
        state_version: 1,
        text: '',
        kind: 'battle_started',
        payload: battleFixtures.started.payload,
      } as never);
      handlers.onEvent({
        seq: 2,
        state_version: 2,
        text: '',
        kind: 'battle_ended',
        payload: end,
      } as never);
    });
    expect(screen.getByRole('region', { name: '포획한 몬스터' })).toBeInTheDocument();
  });

  it('resumes a battle in progress from a reconnect snapshot', () => {
    const { stream } = setup();
    tick(stream, 0);
    act(() => {
      stream.battle.step();
      stream.sendSnapshot();
    });
    expect(screen.getByRole('region', { name: '전투 화면' })).toBeInTheDocument();
    expect(screen.getByTestId('unit-1')).toBeInTheDocument();
  });

  it('pulls the phone back to the game tab when a battle starts', () => {
    const { stream } = setup();
    act(() => uiStore.getState().setMobileTab('map'));
    begin(stream);
    expect(uiStore.getState().mobileTab).toBe('play');
  });

  it('always marks a selected tab during a battle, before and after it', async () => {
    const { stream } = setup();
    const selected = () =>
      within(screen.getByRole('tablist', { name: '화면 전환' }))
        .getAllByRole('tab')
        .filter((t) => t.getAttribute('aria-selected') === 'true')
        .map((t) => t.textContent);
    await screen.findByRole('region', { name: '행동' });
    act(() => uiStore.getState().setMobileTab('army'));
    expect(selected()).toEqual(['부대']);
    begin(stream);
    expect(selected()).toEqual(['플레이']);
    // The battle covers the character/army tabs, so tapping one keeps the play tab marked.
    await userEvent.click(
      within(screen.getByRole('tablist', { name: '화면 전환' })).getByRole('tab', {
        name: '캐릭터',
      }),
    );
    expect(selected()).toEqual(['플레이']);
    await userEvent.click(
      within(screen.getByRole('tablist', { name: '화면 전환' })).getByRole('tab', { name: '지도' }),
    );
    expect(selected()).toEqual(['지도']);
    await userEvent.click(
      within(screen.getByRole('tablist', { name: '화면 전환' })).getByRole('tab', {
        name: '플레이',
      }),
    );
    tick(stream, 200);
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '확인' }));
    expect(selected()).toEqual(['플레이']);
  });
});

afterEach(() => battleStore.getState().reset());

describe('battle view: no raw ids', () => {
  it('names skills in the HUD cooldowns and buttons', () => {
    const { stream } = setup();
    begin(stream);
    tick(stream, 1);
    act(() => {
      stream.battle.submit({ action_id: 'use_skill', skill_id: 'guard' });
    });
    tick(stream, 2);
    const view = screen.getByRole('region', { name: '전투 화면' });
    expect(view).toHaveTextContent('⏱ 방패 방어');
    expect(view).not.toHaveTextContent(/fireball|guard|tame|forest_boar/);
  });

  it('hides zero rewards and says nothing was gained', () => {
    const { handlers } = setup();
    const end = {
      ...battleFixtures.ended.payload,
      result: { type: 'victory', experience: 0, gold: 0, drops: [] },
      tamed: [],
    };
    act(() => {
      handlers.onEvent({
        seq: 1,
        state_version: 1,
        text: '',
        kind: 'battle_started',
        payload: battleFixtures.started.payload,
      } as never);
      handlers.onEvent({
        seq: 2,
        state_version: 2,
        text: '',
        kind: 'battle_ended',
        payload: end,
      } as never);
    });
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('얻은 것은 없다');
    expect(dialog).not.toHaveTextContent(/경험치|골드/);
  });
});
