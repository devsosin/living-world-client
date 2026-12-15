import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { StatusBar } from '@/ui/features/character/StatusBar';
import { CANCEL_CONFIRM_MS } from '@/ui/features/character/CancelMoveButton';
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

  it('at a settlement shows name, 이동, 쉬기 (when offered) and 상점; 이동 opens the map tab', async () => {
    const user = userEvent.setup();
    setup();
    const card = await screen.findByRole('region', { name: '장소' });
    expect(within(card).getByRole('heading')).toHaveTextContent(
      mockWorld.snapshot().map.locations[0]!.name,
    );
    const offered = mockWorld.snapshot().available_actions;
    expect(!!within(card).queryByRole('button', { name: '쉬기' })).toBe(offered.includes('rest'));
    await user.click(within(card).getByRole('button', { name: '이동' }));
    expect(uiStore.getState().mobileTab).toBe('map');
    await user.click(within(card).getByRole('button', { name: '상점' }));
    expect(await screen.findByRole('dialog', { name: '상점' })).toBeInTheDocument();
  });

  it('folds to the title row', async () => {
    const user = userEvent.setup();
    setup();
    const card = await screen.findByRole('region', { name: '장소' });
    await user.click(within(card).getByRole('button', { name: '장소 카드 접기' }));
    expect(within(card).queryByRole('button', { name: '이동' })).toBeNull();
    expect(within(card).getByRole('heading')).toBeInTheDocument();
  });

  it('is gone while moving; the status bar then has the only cancel, and it needs a second tap', async () => {
    const user = userEvent.setup();
    const { queryClient } = setup();
    await screen.findByRole('region', { name: '장소' });
    startMove();
    await act(() => queryClient.invalidateQueries({ queryKey: SNAPSHOT_KEY }));
    await waitFor(() => expect(screen.queryByRole('region', { name: '장소' })).toBeNull());
    const bar = screen.getByRole('banner', { name: '상태 바' });
    await user.click(within(bar).getByRole('button', { name: '이동 취소' }));
    expect(mockWorld.snapshot().movement).not.toBeNull(); // first tap only arms
    await user.click(within(bar).getByRole('button', { name: '정말 취소?' }));
    await waitFor(() => expect(mockWorld.snapshot().movement).toBeNull());
  });

  it('the armed cancel reverts after 3 s without a second tap', async () => {
    const user = userEvent.setup();
    const { queryClient } = setup();
    await screen.findByRole('region', { name: '장소' });
    startMove();
    await act(() => queryClient.invalidateQueries({ queryKey: SNAPSHOT_KEY }));
    const bar = await screen.findByRole('banner', { name: '상태 바' });
    await user.click(await within(bar).findByRole('button', { name: '이동 취소' }));
    await within(bar).findByRole('button', { name: '정말 취소?' });
    await waitFor(
      () => expect(within(bar).getByRole('button', { name: '이동 취소' })).toBeInTheDocument(),
      { timeout: CANCEL_CONFIRM_MS + 1500 },
    );
    expect(mockWorld.snapshot().movement).not.toBeNull();
  }, 10_000);
});
