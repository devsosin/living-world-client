import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createHandlers } from '@/infrastructure/mocks/handlers';
import { MockWorld } from '@/infrastructure/mocks/mockWorld';
import { server } from '@/infrastructure/mocks/server';
import { actionLabel } from '@/domain/actionView';
import { specialActions } from '@/domain/specialActions';
import { createWrapper } from '@/test/queryWrapper';
import { ArmyPanel } from '@/ui/features/character/ArmyPanel';

function setup() {
  const world = new MockWorld({ slotLimit: 2 });
  world.settleTamed([{ id: 1, species: 'wolf', hp: 40, max_hp: 40 }]);
  server.use(...createHandlers(world));
  const { Wrapper } = createWrapper();
  render(<ArmyPanel />, { wrapper: Wrapper });
  return world;
}

describe('unit card actions (CLT-100)', () => {
  it('feed_unit has a label and is not a special action', () => {
    expect(actionLabel('feed_unit')).toBe('급식');
    const world = new MockWorld({ slotLimit: 2 });
    world.settleTamed([{ id: 1, species: 'wolf', hp: 40, max_hp: 40 }]);
    const snap = world.snapshot();
    expect(snap.available_actions).toContain('feed_unit');
    expect(specialActions(snap)).toEqual([]);
  });

  it('feeds a captured monster from its card (bond rises after the server confirms)', async () => {
    const user = userEvent.setup();
    const world = setup();
    const card = (await screen.findByText(/포획 몬스터/)).closest('li')!;
    const before = world.snapshot().army.units[0]!.bond ?? 0;
    await user.click(within(card).getByRole('button', { name: /^급식/ }));
    await waitFor(() => expect(world.snapshot().army.units[0]!.bond).toBe(before + 3));
  });

  it('disables 급식 with a reason when the server says can_feed is false (no food)', async () => {
    const world = new MockWorld({ slotLimit: 2 });
    world.settleTamed([{ id: 1, species: 'wolf', hp: 40, max_hp: 40 }]);
    world.setSupplies(0, 0);
    expect(world.snapshot().army.units[0]!.can_feed).toBe(false);
    server.use(...createHandlers(world));
    const { Wrapper } = createWrapper();
    render(<ArmyPanel />, { wrapper: Wrapper });
    const card = (await screen.findByText(/포획 몬스터/)).closest('li')!;
    const button = within(card).getByRole('button', { name: /^급식/ });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription(/식량이 없거나/);
  });

  it('급식 turns off after feeding today (can_feed false) and costs one food', async () => {
    const user = userEvent.setup();
    const world = setup();
    const card = (await screen.findByText(/포획 몬스터/)).closest('li')!;
    const before = world.snapshot().army;
    expect(before.units[0]!.can_feed).toBe(true);
    await user.click(within(card).getByRole('button', { name: /^급식/ }));
    await waitFor(() => expect(within(card).getByRole('button', { name: /^급식/ })).toBeDisabled());
    expect(world.snapshot().army.upkeep_preview?.food).toBe(before.upkeep_preview!.food - 1);
  });

  it('releases after one confirm; cancel sends nothing', async () => {
    const user = userEvent.setup();
    const world = setup();
    const card = (await screen.findByText(/포획 몬스터/)).closest('li')!;
    await user.click(within(card).getByRole('button', { name: /^방생/ }));
    await user.click(within(card).getByRole('button', { name: '취소' }));
    expect(world.snapshot().army.units).toHaveLength(1);
    await user.click(within(card).getByRole('button', { name: /^방생/ }));
    await user.click(within(card).getByRole('button', { name: '확인' }));
    await waitFor(() => expect(world.snapshot().army.units).toHaveLength(0));
  });
});
