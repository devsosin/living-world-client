import { render, screen, waitFor, within } from '@testing-library/react';
import { createHandlers } from '@/infrastructure/mocks/handlers';
import { MockWorld } from '@/infrastructure/mocks/mockWorld';
import { server } from '@/infrastructure/mocks/server';
import { createWrapper } from '@/test/queryWrapper';
import { ArmyPanel } from '@/ui/features/character/ArmyPanel';

function setup(setupWorld: (w: MockWorld) => void) {
  const world = new MockWorld();
  setupWorld(world);
  server.use(...createHandlers(world));
  const { Wrapper } = createWrapper();
  render(<ArmyPanel />, { wrapper: Wrapper });
  return world;
}

describe('army upkeep panel (CLT-50)', () => {
  it('shows slots used/cap, morale state and the next settlement', async () => {
    setup((w) => {
      w.addMercenary('방패병', 8, 55);
      w.addMercenary('약탈병', 6, 12);
      w.setSupplies(5, 0);
    });
    expect(await screen.findByLabelText('지휘 슬롯')).toHaveTextContent('2/8');
    const shield = screen.getByRole('meter', { name: '방패병 사기' }).closest('li')!;
    expect(within(shield).getByRole('meter', { name: '방패병 사기' })).toHaveAttribute(
      'aria-valuenow',
      '55',
    );
    expect(within(shield).getByText(/동요 · 전투 능력 90%/)).toBeInTheDocument();
    const raider = screen.getByRole('meter', { name: '약탈병 사기' }).closest('li')!;
    expect(within(raider).getByText('불참 · 이탈 위험')).toBeInTheDocument();
    const preview = screen.getByRole('region', { name: '다음 정산 예상' });
    expect(preview).toHaveTextContent('필요 14 / 보유 5');
    expect(preview).toHaveTextContent('부족 9');
    expect(preview).toHaveTextContent('부족 2');
    expect(screen.getByText(/이탈 위험: 약탈병/)).toBeInTheDocument();
  });

  it('shows no preview for an empty army and no warning when supplies cover it', async () => {
    setup(() => undefined);
    await screen.findByText(/부대원이 없습니다/);
    expect(screen.queryByRole('region', { name: '다음 정산 예상' })).toBeNull();
  });

  it('a settlement with too little gold lowers morale after the snapshot', async () => {
    const world = setup((w) => {
      w.addMercenary('방패병', 8, 30);
      w.setSupplies(0, 5);
    });
    await screen.findByRole('region', { name: '다음 정산 예상' });
    world.settleUpkeep();
    expect(world.snapshot().army.units[0]!.morale).toBe(15);
    expect(world.events.map((e) => e.kind)).toEqual(['upkeep_settled', 'unit_morale_changed']);
    await waitFor(() => undefined);
  });

  it('desertion removes the unit', () => {
    const world = new MockWorld();
    world.addMercenary('방패병', 8, 10);
    world.setSupplies(0, 5);
    world.settleUpkeep();
    expect(world.snapshot().army.units).toHaveLength(0);
    expect(world.events.at(-1)?.kind).toBe('unit_deserted');
  });
});
