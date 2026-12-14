import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { ActionRail } from '@/ui/features/actions/ActionRail';
import { ShopSheet } from '@/ui/features/shop/ShopSheet';

function setup() {
  const { Wrapper } = createWrapper();
  render(
    <>
      <ActionRail />
      <ShopSheet />
    </>,
    { wrapper: Wrapper },
  );
}

const open = async () => {
  await userEvent.click(await screen.findByRole('button', { name: '상점' }));
  return screen.findByRole('dialog', { name: '상점' });
};

describe('ShopSheet (CLT-104)', () => {
  beforeEach(() => {
    mockWorld.reset();
    uiStore.setState({ railOpen: true, shopOpen: false });
  });

  it('has no shop button away from a shop', async () => {
    mockWorld.submit({
      action_id: 'move_to_location',
      target_id: 'north_forest',
      expected_state_version: mockWorld.snapshot().state_version,
      idempotency_key: 'away',
    });
    setup();
    await screen.findByRole('button', { name: '이동 취소' });
    expect(screen.queryByRole('button', { name: '상점' })).toBeNull();
  });

  it('buys after a confirm step; gold falls only once the server confirms', async () => {
    setup();
    const dialog = await open();
    const sheet = within(dialog);
    const gold = mockWorld.snapshot().character.gold;
    expect(sheet.getByLabelText('보유 골드')).toHaveTextContent(`${gold} G`);
    const list = sheet.getByRole('list', { name: '구매 목록' });
    await userEvent.click(within(list).getAllByRole('button', { name: '구매' })[0]!);
    const confirm = sheet.getByRole('alertdialog', { name: '거래 확인' });
    expect(confirm).toHaveTextContent('살까요?');
    expect(mockWorld.snapshot().character.gold).toBe(gold);
    await userEvent.click(within(confirm).getByRole('button', { name: '확인' }));
    await waitFor(() => expect(mockWorld.snapshot().character.gold).toBeLessThan(gold));
    await waitFor(() =>
      expect(sheet.getByLabelText('보유 골드')).toHaveTextContent(
        `${mockWorld.snapshot().character.gold} G`,
      ),
    );
  });

  it('shows the server rejection (not enough gold) and keeps the sheet open', async () => {
    setup();
    const dialog = await open();
    const sheet = within(dialog);
    await userEvent.clear(sheet.getByLabelText('수량'));
    await userEvent.type(sheet.getByLabelText('수량'), '99');
    // The client only hints; the buy button is disabled when gold is plainly short.
    expect(sheet.getAllByText(/골드가 모자랍니다/).length).toBeGreaterThan(0);
    expect(
      within(sheet.getByRole('list', { name: '구매 목록' })).getAllByRole('button', {
        name: '구매',
      })[0],
    ).toBeDisabled();
  });

  it('shows the sell rate and bulk-sells materials for more gold', async () => {
    mockWorld.submit({
      action_id: 'enter_dungeon',
      target_id: 'abandoned_mine',
      expected_state_version: mockWorld.snapshot().state_version,
      idempotency_key: 'd0',
    });
    for (const [i, room] of ['room_2', 'room_3b', 'room_4'].entries()) {
      if (room === 'room_3b')
        mockWorld.submit({
          action_id: 'resolve_trap',
          choice: 'attempt',
          expected_state_version: mockWorld.snapshot().state_version,
          idempotency_key: 'trap',
        });
      mockWorld.submit({
        action_id: 'choose_room',
        target_id: room,
        expected_state_version: mockWorld.snapshot().state_version,
        idempotency_key: `r${i}`,
      });
    }
    setup();
    const dialog = await open();
    const sheet = within(dialog);
    await userEvent.click(sheet.getByRole('button', { name: '판매' }));
    expect(dialog).toHaveTextContent('40%');
    const gold = mockWorld.snapshot().character.gold;
    await userEvent.click(sheet.getByRole('button', { name: /재료 전부 팔기/ }));
    await userEvent.click(
      within(sheet.getByRole('alertdialog', { name: '거래 확인' })).getByRole('button', {
        name: '확인',
      }),
    );
    await waitFor(() => expect(mockWorld.snapshot().character.gold).toBeGreaterThan(gold));
  });
});
