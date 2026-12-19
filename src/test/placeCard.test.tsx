import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { StatusBar } from '@/ui/features/character/StatusBar';
import { PlaceCard } from '@/ui/features/place/PlaceCard';
import { ShopSheet } from '@/ui/features/shop/ShopSheet';
import { SNAPSHOT_KEY } from '@/ui/hooks/useSnapshot';

function setup() {
  const { Wrapper, queryClient } = createWrapper();
  render(
    <>
      <StatusBar />
      <PlaceCard />
      <ShopSheet />
    </>,
    { wrapper: Wrapper },
  );
  return { queryClient };
}

const startMove = () =>
  mockWorld.submit({
    action_id: 'move_to_location',
    target_id: 'north_forest',
    expected_state_version: mockWorld.snapshot().state_version,
    idempotency_key: `pc-${Math.random()}`,
  });

describe('place card and move cancel (CLT-99)', () => {
  beforeEach(() => {
    mockWorld.reset();
    uiStore.setState({ mobileTab: 'play', placeCardFolded: false, shopOpen: false });
  });
  afterEach(() => vi.useRealTimers());

  it('at a settlement shows name, 쉬기 (when offered) and 상점, and no 이동 button (all movement is on the map)', async () => {
    const user = userEvent.setup();
    setup();
    const card = await screen.findByRole('region', { name: '장소' });
    expect(within(card).getByRole('heading')).toHaveTextContent(
      mockWorld.snapshot().map.locations[0]!.name,
    );
    const offered = mockWorld.snapshot().available_actions;
    expect(!!within(card).queryByRole('button', { name: '쉬기' })).toBe(offered.includes('rest'));
    expect(within(card).queryByRole('button', { name: '이동' })).toBeNull();
    expect(offered).toContain('move_to_point');
    await user.click(within(card).getByRole('button', { name: '상점' }));
    expect(await screen.findByRole('dialog', { name: '상점' })).toBeInTheDocument();
  });

  it('folds to the title row', async () => {
    const user = userEvent.setup();
    setup();
    const card = await screen.findByRole('region', { name: '장소' });
    await user.click(within(card).getByRole('button', { name: '장소 카드 접기' }));
    expect(within(card).queryByRole('button', { name: '상점' })).toBeNull();
    expect(within(card).getByRole('heading')).toBeInTheDocument();
  });

  it('is gone while moving, and the status bar offers a one-tap cancel (CLT-360)', async () => {
    const { queryClient } = setup();
    await screen.findByRole('region', { name: '장소' });
    startMove();
    uiStore.getState().setMapPick({ point: { x: 40, y: 70 }, location: null });
    await act(() => queryClient.invalidateQueries({ queryKey: SNAPSHOT_KEY }));
    await waitFor(() => expect(screen.queryByRole('region', { name: '장소' })).toBeNull());
    const bar = screen.getByRole('banner', { name: '상태 바' });
    await userEvent.setup().click(within(bar).getByRole('button', { name: '이동 취소' }));
    await waitFor(() => expect(mockWorld.snapshot().movement).toBeNull());
    // The header cancel also drops a destination still being previewed on the map.
    expect(uiStore.getState().mapPick).toBeNull();
  });
});

describe('허수아비 공격 (auto training on the place card)', () => {
  beforeEach(() => {
    mockWorld.reset();
    uiStore.setState({ mobileTab: 'play', placeCardFolded: false, shopOpen: false });
  });

  it('starts and stops auto training with a one-line status and no numbers', async () => {
    const user = userEvent.setup();
    setup();
    const card = await screen.findByRole('region', { name: '장소' });
    await user.click(await within(card).findByRole('button', { name: '허수아비 공격' }));
    const status = (await within(card).findByText('허수아비를 치는 중')).closest('[role=status]')!;
    expect(status.textContent).not.toMatch(/\d/);
    await user.click(within(card).getByRole('button', { name: '허수아비 공격 멈추기' }));
    await waitFor(() => expect(within(card).queryByRole('status')).toBeNull());
    expect(within(card).getByRole('button', { name: '허수아비 공격' })).toBeInTheDocument();
  });

  it('is driven by the training special actions, which the action panel does not list', async () => {
    const user = userEvent.setup();
    setup();
    const card = await screen.findByRole('region', { name: '장소' });
    await user.click(await within(card).findByRole('button', { name: '허수아비 공격' }));
    await within(card).findByRole('status');
    const snap = mockWorld.snapshot();
    expect(snap.special_actions?.map((a) => a.action_id)).toEqual(['stop_training']);
    expect(screen.queryByRole('region', { name: '행동' })).toBeNull();
    expect(JSON.stringify(snap.character.auto_training)).not.toMatch(/hits/);
  });
});
