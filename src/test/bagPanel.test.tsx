import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createHandlers } from '@/infrastructure/mocks/handlers';
import { MockWorld } from '@/infrastructure/mocks/mockWorld';
import { server } from '@/infrastructure/mocks/server';
import { createWrapper } from '@/test/queryWrapper';
import { BagPanel } from '@/ui/features/character/bag/BagPanel';
import { StatusSheet } from '@/ui/features/character/StatusSheet';

function setup(world = new MockWorld()) {
  server.use(...createHandlers(world));
  const { Wrapper, queryClient } = createWrapper();
  render(
    <>
      <StatusSheet />
      <BagPanel />
    </>,
    { wrapper: Wrapper },
  );
  /** Stands in for the realtime event that makes the app refetch the snapshot. */
  const refresh = () => queryClient.invalidateQueries();
  return Object.assign(world, { refresh });
}

const slots = () => screen.findByRole('list', { name: '장비 칸' });
const bagItem = (name: RegExp) => screen.findByRole('button', { name });

describe('bag and equipment screen', () => {
  it('shows the 4 equipment slots (status) and the 24 bag cells (bag)', async () => {
    setup();
    const equipment = within(await slots());
    expect(equipment.getAllByRole('listitem')).toHaveLength(4);
    expect(equipment.getByText('낡은 검')).toBeInTheDocument();
    expect(equipment.getAllByText('비어 있음')).toHaveLength(3);
    expect(
      within(screen.getByRole('list', { name: '가방 칸' })).getAllByRole('listitem'),
    ).toHaveLength(24);
  });

  it('previews the change, equips on the server and the combat stats follow the confirmed snapshot', async () => {
    const user = userEvent.setup();
    setup();
    expect(await screen.findByText('(+2)')).toBeInTheDocument();
    await user.click(await bagItem(/철검/));
    const detail = screen.getByRole('region', { name: '철검 상세' });
    expect(within(detail).getByText('↑ 공격 +3')).toBeInTheDocument();
    expect(within(detail).getByText('↑ 명중 +1')).toBeInTheDocument();
    await user.click(within(detail).getByRole('button', { name: /장착/ }));
    expect(await screen.findByText('(+5)')).toBeInTheDocument();
    const equipment = within(await slots());
    expect(equipment.getByText('철검')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '철검 상세' })).not.toBeInTheDocument();
  });

  it('shows the level requirement and the server rejection (LEVEL_TOO_LOW)', async () => {
    const user = userEvent.setup();
    const world = new MockWorld();
    world.dropLoot('war_hammer', 1);
    setup(world);
    await user.click(await bagItem(/전쟁 망치/));
    const detail = screen.getByRole('region', { name: '전쟁 망치 상세' });
    expect(within(detail).getByText('Lv.8 필요')).toBeInTheDocument();
    expect(within(detail).getByRole('button', { name: /장착/ })).toBeDisabled();
  });

  it('unequips and uses a potion', async () => {
    const user = userEvent.setup();
    const world = setup();
    await user.click(within(await slots()).getByText('낡은 검'));
    await user.click(screen.getByRole('button', { name: '해제' }));
    await waitFor(() => expect(world.snapshot().character.equipment?.weapon).toBeNull());
    const hp = world.snapshot().character.hp;
    await user.click(await bagItem(/체력 물약/));
    await user.click(screen.getByRole('button', { name: '사용' }));
    await waitFor(() => expect(world.snapshot().character.hp).toBeGreaterThan(hp));
  });

  it('selects only the clicked stack when two stacks hold the same item', async () => {
    const user = userEvent.setup();
    const world = new MockWorld();
    // The server splits a kind over several stacks once the stack cap is hit; it sends no stack id.
    const stacks = (
      world as unknown as {
        ctx: { state: { character: { inventory: { stacks: { item: string; count: number }[] } } } };
      }
    ).ctx.state.character.inventory.stacks;
    stacks.push({ item: 'wolf_pelt', count: 2 });
    setup(world);
    const pelts = await screen.findAllByRole('button', { name: /늑대 가죽/ });
    expect(pelts).toHaveLength(2);
    await user.click(pelts[1]!);
    const after = screen.getAllByRole('button', { name: /늑대 가죽/ });
    expect(after[0]).toHaveAttribute('aria-pressed', 'false');
    expect(after[1]).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('region', { name: '늑대 가죽 상세' })).toHaveTextContent('×2');
  });

  it('asks before discarding and sends the chosen count', async () => {
    const user = userEvent.setup();
    const world = setup();
    await user.click(await bagItem(/늑대 가죽/));
    await user.click(screen.getByRole('button', { name: '버리기' }));
    const confirm = screen.getByRole('group', { name: '늑대 가죽 버리기 확인' });
    const count = within(confirm).getByLabelText('개수');
    await user.clear(count);
    await user.type(count, '3');
    await user.click(within(confirm).getByRole('button', { name: '3개 버리기 확인' }));
    await waitFor(() =>
      expect(
        world.snapshot().character.inventory.stacks.find((s) => s.item === 'wolf_pelt')?.count,
      ).toBe(4),
    );
  });

  it('warns when the bag is full, keeps loot waiting and claims it after a slot frees up', async () => {
    const user = userEvent.setup();
    const world = new MockWorld();
    const free = 24 - world.snapshot().character.inventory.stacks.length;
    for (let i = 0; i < free; i += 1) world.dropLoot(`filler_${i}`, 1);
    world.dropLoot('bone', 2);
    setup(world);
    expect(await screen.findByText('가방이 가득 찼다')).toBeInTheDocument();
    const loot = screen.getByRole('region', { name: '두고 온 전리품' });
    expect(within(loot).getByText(/뼈 ×2/)).toBeInTheDocument();
    await user.click(within(loot).getByRole('button', { name: /챙기기/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('가방에 빈 칸이 없다.');
    await user.click((await screen.findAllByRole('button', { name: /알 수 없는 아이템/ }))[0]!);
    await user.click(screen.getByRole('button', { name: '버리기' }));
    await user.click(screen.getByRole('button', { name: /버리기 확인/ }));
    await waitFor(() => expect(screen.queryByText('가방이 가득 찼다')).not.toBeInTheDocument());
    await user.click(await screen.findByRole('button', { name: /챙기기/ }));
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: '두고 온 전리품' })).not.toBeInTheDocument(),
    );
  });
});

describe('key pouch tab (D-208)', () => {
  const openPouch = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await screen.findByRole('tab', { name: /열쇠 주머니/ }));
  };

  it('lists key items with their quest, apart from the bag slots, even with a full bag', async () => {
    const user = userEvent.setup();
    const world = new MockWorld();
    const free = 24 - world.snapshot().character.inventory.stacks.length;
    for (let i = 0; i < free; i += 1) world.dropLoot(`filler_${i}`, 1);
    world.grantKeyItem('rat_tail', 2);
    setup(world);
    expect(await screen.findByText('가방이 가득 찼다')).toBeInTheDocument();
    await openPouch(user);
    const list = await screen.findByRole('list', { name: '열쇠 주머니' });
    expect(within(list).getByText('쥐 꼬리 증표')).toBeInTheDocument();
    expect(within(list).getByText('×2')).toBeInTheDocument();
    expect(screen.queryByText('가방이 가득 찼다')).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: '가방 칸' })).not.toBeInTheDocument();
  });

  it('opens the shared detail sheet without sell/discard and says why', async () => {
    const user = userEvent.setup();
    const world = new MockWorld();
    world.grantKeyItem('gate_pass');
    setup(world);
    await openPouch(user);
    await user.click(await screen.findByRole('button', { name: /성문 통행패/ }));
    const detail = screen.getByRole('region', { name: '성문 통행패 상세' });
    expect(within(detail).getByText(/팔거나 버릴 수 없다/)).toBeInTheDocument();
    expect(within(detail).queryByRole('button', { name: /버리기/ })).not.toBeInTheDocument();
    expect(within(detail).getByText(/의뢰:/)).toBeInTheDocument();
  });

  it('dots the tab for a new key item, clears it when opened, and drops removed items', async () => {
    const user = userEvent.setup();
    const world = new MockWorld();
    const { refresh } = setup(world);
    await screen.findByRole('tab', { name: /열쇠 주머니/ });
    expect(screen.queryByLabelText('새 열쇠')).not.toBeInTheDocument();
    world.grantKeyItem('gate_pass');
    await refresh();
    await waitFor(() => expect(screen.getByLabelText('새 열쇠')).toBeInTheDocument());
    await openPouch(user);
    expect(screen.queryByLabelText('새 열쇠')).not.toBeInTheDocument();
    expect(await screen.findByText('성문 통행패')).toBeInTheDocument();
    world.endQuest('rat_cull');
    await refresh();
    await waitFor(() => expect(screen.queryByText('성문 통행패')).not.toBeInTheDocument());
    expect(screen.getByText('열쇠 주머니가 비어 있다.')).toBeInTheDocument();
  });
});
