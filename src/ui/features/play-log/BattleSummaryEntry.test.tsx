import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WorldEvent } from '@/domain/events';
import { groupLog, type LogRow } from '@/domain/logGroups';
import { battleLogStore } from '@/state/battleLogStore';
import { createWrapper } from '@/test/queryWrapper';
import { BattleSummaryEntry } from './BattleSummaryEntry';

const ev = (seq: number, kind: string, payload: unknown, text: string) =>
  ({ seq, state_version: seq, kind, payload, text }) as unknown as WorldEvent;

const rows = groupLog([
  ev(
    1,
    'battle_started',
    {
      battle_id: 5,
      map: { width: 1, height: 1 },
      tick_ms: 200,
      max_ticks: 9,
      units: [{ id: 2, side: 'hostile', is_player: false, appearance: { species: 'wolf' } }],
    },
    '전투가 시작됐다.',
  ),
  ev(
    2,
    'battle_ended',
    {
      battle_id: 5,
      tick: 12,
      result: { type: 'victory', experience: 45, gold: 0, drops: [] },
      tamed: [],
    },
    '늑대를 쓰러뜨렸다.',
  ),
]);
const row = rows[0] as Extract<LogRow, { type: 'battle' }>;

describe('BattleSummaryEntry', () => {
  it('is one collapsed line that expands to the saved battle log', async () => {
    battleLogStore.getState().save(5, [{ tick: 3, text: '나 → 늑대 공격, 피해 7' }]);
    render(
      <ol>
        <BattleSummaryEntry row={row} />
      </ol>,
      { wrapper: createWrapper().Wrapper },
    );
    const button = screen.getByRole('button', { name: /늑대 1마리 격파 · 12틱 · 경험치 \+45/ });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/공격, 피해 7/)).toBeNull();
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/공격, 피해 7/)).toBeInTheDocument();
    expect(screen.getByText('늑대를 쓰러뜨렸다.')).toBeInTheDocument();
  });
});

describe('BattleSummaryEntry of a joint battle (CLT-365)', () => {
  const jointRows = groupLog([
    ev(
      1,
      'battle_started',
      {
        battle_id: 6,
        map: { width: 1, height: 1 },
        tick_ms: 200,
        max_ticks: 9,
        units: [
          { id: 1, side: 'allied', is_player: true, owner: 1, max_hp: 9, max_mp: 0 },
          { id: 3, side: 'allied', is_player: true, owner: 201, max_hp: 9, max_mp: 0 },
          { id: 2, side: 'hostile', is_player: false, appearance: { species: 'wolf' } },
        ],
      },
      '전투가 시작됐다.',
    ),
    ev(
      2,
      'battle_ended',
      {
        battle_id: 6,
        tick: 30,
        result: { type: 'victory', experience: 90, gold: 40, drops: [] },
        tamed: [],
        replay_available: true,
        party: {
          sharers: 2,
          contributions: [
            { character: 1, damage_dealt: 30, damage_taken: 4, participated: true },
            { character: 201, damage_dealt: 50, damage_taken: 0, participated: true },
          ],
          my_reward: { experience: 45, gold: 20, drops: [] },
        },
      },
      '늑대를 쓰러뜨렸다.',
    ),
  ]);
  const joint = jointRows[0] as Extract<LogRow, { type: 'battle' }>;

  it('shows my share (not the party total), a 공동 tag, the replay link and the party sheet', async () => {
    render(
      <ol>
        <BattleSummaryEntry row={joint} />
      </ol>,
      { wrapper: createWrapper().Wrapper },
    );
    const line = screen.getByRole('button', { name: /공동 전투 2명 · 경험치 \+45 · 골드 \+20/ });
    expect(line).not.toHaveTextContent('경험치 +90');
    expect(screen.getByText('공동')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '다시 보기' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '파티 결과' }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('경험치 +45')).toBeInTheDocument();
    expect(within(sheet).getByTestId('contribution-201')).toBeInTheDocument();
  });

  it('has no party button for a one-player battle', () => {
    render(
      <ol>
        <BattleSummaryEntry row={row} />
      </ol>,
      { wrapper: createWrapper().Wrapper },
    );
    expect(screen.queryByRole('button', { name: '파티 결과' })).toBeNull();
    expect(screen.queryByText('공동')).toBeNull();
  });
});
