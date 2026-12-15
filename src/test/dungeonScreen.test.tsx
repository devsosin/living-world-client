import { loadDismissedOutcome } from '@/state/dismissedOutcome';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { battleStore } from '@/state/battleStore';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { DungeonScreen } from '@/ui/features/dungeon/DungeonScreen';
import { DungeonSummary } from '@/ui/features/dungeon/DungeonSummary';
import { PlaceCard } from '@/ui/features/place/PlaceCard';
import { useEventSink } from '@/ui/hooks/useEventLog';
import { useDungeonScreen } from '@/ui/hooks/useDungeonScreen';
import { useEffect } from 'react';
import { useSnapshot } from '@/ui/hooks/useSnapshot';

const send = (draft: Partial<Parameters<typeof mockWorld.submit>[0]>) =>
  mockWorld.submit({
    expected_state_version: mockWorld.snapshot().state_version,
    idempotency_key: `k-${Math.random()}`,
    ...draft,
  } as Parameters<typeof mockWorld.submit>[0]);

function clearRun() {
  for (const draft of [
    { action_id: 'enter_dungeon', target_id: 'abandoned_mine' },
    { action_id: 'choose_room', target_id: 'room_2' },
    { action_id: 'resolve_trap', choice: 'attempt' },
    { action_id: 'choose_room', target_id: 'room_3b' },
    { action_id: 'choose_room', target_id: 'room_4' },
  ])
    send(draft as never);
}

/** Replays the mock world's events into the log the way the socket would. */
function Feed() {
  useSnapshot();
  const sink = useEventSink();
  useEffect(() => {
    mockWorld.events.forEach(sink);
  });
  return null;
}

function Screens() {
  const s = useDungeonScreen();
  if (s.screen === 'run') return <DungeonScreen run={s.run} />;
  if (s.screen === 'summary') return <DungeonSummary outcome={s.outcome} />;
  return <PlaceCard />;
}

function setup() {
  const { Wrapper } = createWrapper();
  return render(
    <>
      <Feed />
      <Screens />
    </>,
    { wrapper: Wrapper },
  );
}

describe('dungeon screens (CLT-63, CLT-64)', () => {
  beforeEach(() => {
    localStorage.clear();
    mockWorld.reset();
    uiStore.setState({ dismissedDungeonOutcome: '', placeCardFolded: false });
  });

  it('asks before entering, says a fight starts, and enters only on confirm', async () => {
    setup();
    await userEvent.click(await screen.findByRole('button', { name: /던전 입장/ }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('전투가 시작');
    expect(dialog).toHaveTextContent('권장 레벨');
    expect(mockWorld.snapshot().dungeon).toBeNull();
    await userEvent.click(within(dialog).getByRole('button', { name: '들어가서 싸운다' }));
    await screen.findByRole('region', { name: '던전' });
    expect(mockWorld.snapshot().dungeon?.status).toBe('active');
  });

  it('shows the cooldown in the confirm and blocks entering while closed', async () => {
    clearRun();
    setup();
    await userEvent.click(
      within(await screen.findByRole('dialog', { name: '던전 정복' })).getByRole('button', {
        name: '확인',
      }),
    );
    await userEvent.click(await screen.findByRole('button', { name: /던전 입장/ }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('재입장까지 게임 2일');
    expect(within(dialog).getByRole('button', { name: '들어가서 싸운다' })).toBeDisabled();
  });

  it('plays a run: trap choice gates the cards, rest heals once, leaving asks first', async () => {
    send({ action_id: 'enter_dungeon', target_id: 'abandoned_mine' });
    send({ action_id: 'choose_room', target_id: 'room_2' });
    setup();
    const region = await screen.findByRole('region', { name: '던전' });
    const next = within(region).getByRole('region', { name: '다음 방' });
    expect(within(next).getAllByRole('button')[0]).toBeDisabled();
    expect(within(next).getAllByText(/기척: 알 수 없음/)).toHaveLength(2);
    await userEvent.click(within(region).getByRole('button', { name: '해제 시도' }));
    await waitFor(() => expect(within(next).getAllByRole('button')[0]).toBeEnabled());
    expect(within(region).getByRole('list', { name: '지나온 방' })).toBeInTheDocument();
    await userEvent.click(within(next).getByRole('button', { name: /왼쪽 갱도/ }));
    const rest = await within(region).findByRole('button', { name: /휴식/ });
    await userEvent.click(rest);
    await waitFor(() => expect(within(region).queryByRole('button', { name: /휴식/ })).toBeNull());
    expect(within(region).getByText(/이미 쉬었다/)).toBeInTheDocument();
    expect(within(region).getByText(/숨을 골랐다/)).toBeInTheDocument();

    await userEvent.click(within(region).getByRole('button', { name: '물러나기' }));
    const ask = await screen.findByRole('alertdialog');
    await userEvent.click(within(ask).getByRole('button', { name: '계속 탐험' }));
    expect(mockWorld.snapshot().dungeon).not.toBeNull();
    await userEvent.click(within(region).getByRole('button', { name: '물러나기' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: '물러난다' }),
    );
    await waitFor(() => expect(mockWorld.snapshot().dungeon).toBeNull());
  });

  it('resumes the run from the snapshot after a reload (fresh client, same server state)', async () => {
    send({ action_id: 'enter_dungeon', target_id: 'abandoned_mine' });
    send({ action_id: 'choose_room', target_id: 'room_2' });
    setup();
    const region = await screen.findByRole('region', { name: '던전' });
    expect(region).toHaveTextContent('바닥에 가는 줄이 걸려 있다.');
  });

  it('shows the clear summary with exp, gold, items, skills and cooldown, then returns to the place', async () => {
    clearRun();
    setup();
    const dialog = await screen.findByRole('dialog', { name: '던전 정복' });
    expect(dialog).toHaveTextContent('+410');
    expect(dialog).toHaveTextContent('통과한 방');
    expect(within(dialog).getByRole('region', { name: '얻은 아이템' })).toHaveTextContent('×3');
    expect(within(dialog).getByRole('region', { name: '스킬 변화' })).toHaveTextContent('1 → 2');
    expect(dialog).toHaveTextContent('재입장까지 게임 2일');
    await userEvent.click(within(dialog).getByRole('button', { name: '확인' }));
    await screen.findByRole('region', { name: '장소' });
  });

  it('keeps the summary closed after a reload', async () => {
    clearRun();
    const first = setup();
    await userEvent.click(
      within(await screen.findByRole('dialog', { name: '던전 정복' })).getByRole('button', {
        name: '확인',
      }),
    );
    first.unmount();
    // A reload rebuilds the store from storage; the same clear event comes back from the log.
    uiStore.setState({ dismissedDungeonOutcome: loadDismissedOutcome() });
    setup();
    await screen.findByRole('region', { name: '장소' });
    expect(screen.queryByRole('dialog', { name: '던전 정복' })).toBeNull();
  });
});

describe('dungeon and battle order (CLT-64)', () => {
  it('shows the battle first and returns to the run once the result is closed', async () => {
    send({ action_id: 'enter_dungeon', target_id: 'abandoned_mine' });
    const start = { battle_id: 5, units: [], setting: { terrain: 'dungeon' } } as never;
    battleStore.getState().startBattle(start);
    setup();
    await waitFor(() => expect(screen.queryByRole('region', { name: '던전' })).toBeNull());
    battleStore.getState().clear();
    await screen.findByRole('region', { name: '던전' });
  });
});
