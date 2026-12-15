import { render, screen } from '@testing-library/react';
import type { BattleEnd } from '@/domain/battle';
import { BattleResult } from '@/ui/features/battle/BattleResult';

const ended = (result: BattleEnd['result']): BattleEnd => ({
  battle_id: 9,
  tick: 40,
  result,
  tamed: [],
});

describe('BattleResult in a dungeon room (CLT-64)', () => {
  it('tells a flee leaves the run on the same room', () => {
    render(<BattleResult end={ended({ type: 'fled' })} inDungeon onDismiss={() => {}} />);
    expect(screen.getByText(/같은 방에서 다시 맞서거나 물러날 수 있습니다/)).toBeInTheDocument();
  });

  it('tells a draw can be fought again', () => {
    render(<BattleResult end={ended({ type: 'draw' })} inDungeon onDismiss={() => {}} />);
    expect(screen.getByText(/같은 방에서 다시 맞설 수 있습니다/)).toBeInTheDocument();
  });

  it('keeps the world wording outside a dungeon', () => {
    render(<BattleResult end={ended({ type: 'fled' })} onDismiss={() => {}} />);
    expect(screen.getByText(/월드 위치는 그대로입니다/)).toBeInTheDocument();
  });
});
