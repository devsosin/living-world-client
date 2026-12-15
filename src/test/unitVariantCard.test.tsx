import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Army } from '@/domain/army';
import { ArmySummary } from '@/ui/features/character/ArmySummary';
import army from '@/infrastructure/mocks/phase2/fixtures/army_variants.json';
import { MOCK_UNIT_TRAITS } from '@/infrastructure/mocks/phase2/variants';

const renderArmy = (a: unknown = army) =>
  render(<ArmySummary army={a as Army} unitTraits={MOCK_UNIT_TRAITS} />);

describe('army card individual variants (CLT-74)', () => {
  it('shows title, rarity word and trait chips of a rare individual', () => {
    renderArmy();
    const info = screen.getByRole('group', { name: '숲멧돼지 개체 정보' });
    expect(within(info).getByText('희귀')).toBeInTheDocument();
    expect(within(info).getByText('철갑 멧돼지')).toBeInTheDocument();
    const traits = within(info).getByRole('list', { name: '숲멧돼지 특성' });
    expect(
      within(traits)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['두꺼운 가죽', '들이받기']);
  });

  it('opens trait text and stat deviation on tap (no hover on a phone)', async () => {
    renderArmy();
    const info = screen.getByRole('group', { name: '숲멧돼지 개체 정보' });
    await userEvent.click(within(info).getByText(/특성 설명/));
    expect(within(info).getByText('방어가 22% 높다.')).toBeVisible();
    const dev = within(info).getByRole('list', { name: '숲멧돼지 능력치 편차' });
    expect(dev).toHaveTextContent('방어 +6%');
    expect(dev).toHaveTextContent('공격 −1%');
    expect(dev).not.toHaveTextContent('회피');
  });

  it('marks all three rarities with a word, not colour alone', () => {
    renderArmy();
    expect(screen.getByText('특이')).toBeInTheDocument();
    expect(screen.getByText('희귀')).toBeInTheDocument();
    expect(screen.getByText('전설')).toBeInTheDocument();
  });

  it('an ordinary individual adds only a collapsed deviation line, no title or rarity', () => {
    renderArmy();
    const info = screen.getAllByRole('group', { name: '늑대 개체 정보' })[0]!;
    expect(within(info).queryByText(/특이|희귀|전설/)).not.toBeInTheDocument();
    expect(within(info).getByText('능력치 편차')).toBeInTheDocument();
  });

  it('a response without variant renders no variant block', () => {
    const old = {
      units: (army.units as { variant?: unknown }[]).map((u) => ({ ...u, variant: undefined })),
    };
    renderArmy(old);
    expect(screen.queryByRole('group', { name: /개체 정보/ })).not.toBeInTheDocument();
  });
});
