import { render, screen } from '@testing-library/react';
import type { BattleEnd } from '@/domain/battle';
import { BattleResult, FLED_REWARD_NOTE } from '@/ui/features/battle/BattleResult';

const end: BattleEnd = {
  battle_id: 7,
  tick: 40,
  result: { type: 'victory', experience: 12, gold: 5, drops: [] },
  tamed: [],
};

describe('BattleResult with fled enemies', () => {
  it('explains the partial reward when an enemy fled', () => {
    render(<BattleResult end={end} fledEnemies onDismiss={() => {}} />);
    expect(screen.getByText(FLED_REWARD_NOTE)).toBeInTheDocument();
    expect(FLED_REWARD_NOTE).toContain('도주한 적');
  });

  it('adds nothing when nobody fled', () => {
    render(<BattleResult end={end} onDismiss={() => {}} />);
    expect(screen.queryByText(FLED_REWARD_NOTE)).toBeNull();
  });
});
