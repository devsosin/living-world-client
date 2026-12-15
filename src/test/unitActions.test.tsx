import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createHandlers } from '@/infrastructure/mocks/handlers';
import { MockWorld } from '@/infrastructure/mocks/mockWorld';
import { server } from '@/infrastructure/mocks/server';
import { actionLabel, railActions } from '@/domain/actionView';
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
  it('feed_unit has a label and never lands in the action rail', () => {
    expect(actionLabel('feed_unit')).toBe('급식');
    const world = new MockWorld({ slotLimit: 2 });
    world.settleTamed([{ id: 1, species: 'wolf', hp: 40, max_hp: 40 }]);
    const snap = world.snapshot();
    expect(snap.available_actions).toContain('feed_unit');
    expect(railActions(snap)).not.toContain('feed_unit');
  });

  it('feeds a captured monster from its card (bond rises after the server confirms)', async () => {
    const user = userEvent.setup();
    const world = setup();
    const card = (await screen.findByText(/포획 몬스터/)).closest('li')!;
    const before = world.snapshot().army.units[0]!.bond ?? 0;
    await user.click(within(card).getByRole('button', { name: /^급식/ }));
    await waitFor(() => expect(world.snapshot().army.units[0]!.bond).toBe(before + 3));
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
