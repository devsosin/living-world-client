import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act } from 'react';
import { BattleStream } from '@/infrastructure/mocks/battle/BattleStream';
import { MockJointBattle } from '@/infrastructure/mocks/battle/MockJointBattle';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { battleStore } from '@/state/battleStore';
import { createWrapper } from '@/test/queryWrapper';
import { resetWithSpecialAction } from '@/test/specialRail';
import { createRealtimeHandlers } from '@/ui/hooks/realtimeHandlers';
import { AppShell } from '@/ui/layout/AppShell';
import { SNAPSHOT_KEY } from '@/ui/hooks/useSnapshot';
import type { WorldSnapshot } from '@/domain/snapshot';

async function setup(players: 2 | 3 = 3) {
  resetWithSpecialAction();
  mockWorld.seedParty(players - 1);
  const { Wrapper, queryClient } = createWrapper();
  render(<AppShell />, { wrapper: Wrapper });
  await screen.findByRole('region', { name: '행동' });
  const me = (queryClient.getQueryData(SNAPSHOT_KEY) as WorldSnapshot).character.id;
  const members = (queryClient.getQueryData(SNAPSHOT_KEY) as WorldSnapshot).party!.members;
  const handlers = createRealtimeHandlers({ queryClient, sink: () => {}, setConnection: () => {} });
  const battle = new MockJointBattle(
    9,
    members.map((m, i) => ({
      character: m.character_ref,
      unit: i + 1,
      maxHp: 60,
      job: 'adventurer',
    })),
    me,
  );
  const stream = new BattleStream({ handlers, battle });
  act(() => {
    stream.start();
    stream.stop();
  });
  return { stream, members, me };
}
const tick = (stream: BattleStream, n = 1) =>
  act(() => {
    for (let i = 0; i < n && !stream.battle.ended; i++) stream.tick();
  });

describe('joint battle screen', () => {
  it('shows every member with name, HP and action; my row is marked and mine alone has controls', async () => {
    const { stream, members } = await setup(3);
    tick(stream, 3);
    const roster = screen.getByRole('list', { name: '파티원 상태' });
    expect(within(roster).getAllByRole('listitem')).toHaveLength(3);
    const mine = screen.getByTestId('roster-1');
    expect(within(mine).getByText('나')).toBeInTheDocument();
    expect(mine).toHaveAttribute('aria-label', expect.stringContaining(members[0]!.name));
    expect(screen.getByTestId('roster-2')).toHaveAttribute(
      'aria-label',
      expect.stringContaining(members[1]!.name),
    );
    // Partners wear their own ring; my unit does not.
    expect(screen.getByTestId('unit-2')).toContainElement(
      screen.getAllByTestId('partner-ring')[0]!,
    );
    expect(screen.getAllByTestId('partner-ring')).toHaveLength(2);
    expect(screen.getByRole('region', { name: '내 캐릭터 전투 입력' })).toBeInTheDocument();
    expect(screen.getAllByRole('region', { name: /전투 입력/ })).toHaveLength(1);
    // Party members play on autopilot; I do not.
    const rosterList = screen.getByRole('list', { name: '파티원 상태' });
    expect(within(rosterList).getAllByText('자동')).toHaveLength(2);
    expect(within(rosterList).getAllByTestId(/^autopilot-/)).toHaveLength(2);
    expect(within(rosterList).getByLabelText(/^나 /)).not.toHaveTextContent('자동');
  });

  it('shows the party summary with my own reward when the server ends the battle', async () => {
    const { stream } = await setup(2);
    tick(stream, 150);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: '승리' })).toBeInTheDocument();
    const summary = within(dialog).getByRole('region', { name: '파티 결과' });
    expect(within(summary).getByText(/내 몫/)).toBeInTheDocument();
    expect(within(summary).getByText('경험치 +18')).toBeInTheDocument();
    expect(within(summary).getAllByRole('listitem').length).toBeGreaterThanOrEqual(2);
    expect(within(summary).getAllByRole('meter').length).toBe(4);
    // Every member's outcome and reward, not only mine.
    const outcomes = within(summary).getAllByTestId(/^outcome-/);
    expect(outcomes.length).toBe(2);
    expect(outcomes.map((o) => o.textContent)).toEqual(['승리', '승리']);
    expect(within(summary).getAllByTestId(/^reward-/)[0]).toHaveTextContent('경험치 +18');
    // The party's totals are not repeated as if they were mine.
    expect(within(dialog).queryByText('경험치 +54')).toBeNull();
    await userEvent.click(within(dialog).getByRole('button', { name: '확인' }));
    expect(battleStore.getState().phase).toBe('idle');
  });

  it('turns my controls into a watcher note once my character is out; the others go on', async () => {
    const { stream, me } = await setup(2);
    tick(stream, 2);
    const start = battleStore.getState().start!;
    const mineUnit = start.units.find((u) => u.owner === me && u.is_player)!;
    const cur = battleStore.getState().current!;
    act(() => {
      battleStore.getState().receive({
        kind: 'battle_frame',
        ...cur,
        tick: cur.tick + 1,
        units: cur.units.map((u) =>
          u.id === mineUnit.id ? { ...u, hp: 0, state: 'defeated' as const } : u,
        ),
        available_actions: [],
      });
    });
    expect(screen.queryByRole('region', { name: /전투 입력/ })).toBeNull();
    expect(screen.getByText(/동료의 전투를 지켜보는 중/)).toBeInTheDocument();
    expect(screen.getByTestId(`roster-${mineUnit.id}`)).toHaveTextContent('쓰러짐');
  });
});
