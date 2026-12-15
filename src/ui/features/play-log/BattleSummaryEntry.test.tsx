import { render, screen } from '@testing-library/react';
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
