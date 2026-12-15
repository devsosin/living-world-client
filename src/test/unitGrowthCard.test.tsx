import { render, screen, within } from '@testing-library/react';
import type { Army } from '@/domain/army';
import { ArmySummary } from '@/ui/features/character/ArmySummary';
import { MOCK_UNIT_SKILLS } from '@/infrastructure/mocks/phase2/catalog';
import army from '@/infrastructure/mocks/phase2/fixtures/army_tamed_units.json';

const renderArmy = (a: unknown = army) =>
  render(<ArmySummary army={a as Army} unitSkills={MOCK_UNIT_SKILLS} />);

describe('army card growth', () => {
  it('shows level, XP and bond meters and the unlocked skill chip', () => {
    renderArmy();
    const growth = screen.getAllByLabelText('늑대 성장')[0]!;
    expect(within(growth).getByText('Lv 3')).toBeInTheDocument();
    expect(within(growth).getByRole('meter', { name: '늑대 경험치' })).toHaveAttribute(
      'aria-valuetext',
      '210 / 300',
    );
    expect(within(growth).getByRole('meter', { name: '늑대 유대감' })).toHaveAttribute(
      'aria-valuenow',
      '28',
    );
    expect(within(growth).getByText('무리 사냥')).toBeInTheDocument();
  });

  it('marks a unit at its level cap and shows no locked skill', () => {
    renderArmy();
    expect(screen.getByText('상한 Lv 10')).toBeInTheDocument();
    const boar = screen.getByLabelText('숲멧돼지 성장');
    expect(within(boar).queryByText('돌진')).not.toBeInTheDocument();
    expect(screen.queryByText(/해금/)).not.toBeInTheDocument();
  });

  it('a unit without growth data renders as before', () => {
    renderArmy({
      units: [
        {
          id: 5,
          name: '용병',
          kind: { type: 'mercenary' },
          stats: (army.units[0] as { stats: object }).stats,
          hp: 10,
          status: 'ready',
        },
      ],
    });
    expect(screen.queryByLabelText('용병 성장')).not.toBeInTheDocument();
  });
});
