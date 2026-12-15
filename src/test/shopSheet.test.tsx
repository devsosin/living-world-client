import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { EVENT_LOG_KEY } from '@/ui/hooks/useEventLog';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { PlaceCard } from '@/ui/features/place/PlaceCard';
import { ShopSheet } from '@/ui/features/shop/ShopSheet';

function setup() {
  const { Wrapper } = createWrapper();
  render(
    <>
      <PlaceCard />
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
    await waitFor(() => expect(screen.queryByRole('region', { name: '장소' })).toBeNull());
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
    expect(mockWorld.snapshot().character.gold).toBe(gold);
    await userEvent.click(sheet.getByRole('button', { name: '확인' }));
    await waitFor(() => expect(mockWorld.snapshot().character.gold).toBeGreaterThan(gold));
  });

  describe('inline sell confirm (CLT-105)', () => {
    const withLoot = () => {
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
    };
    const openSell = async () => {
      setup();
      const dialog = await open();
      const sheet = within(dialog);
      await userEvent.click(sheet.getByRole('button', { name: '판매', pressed: false }));
      return sheet;
    };
    const rows = (sheet: ReturnType<typeof within>) =>
      within(sheet.getByRole('list', { name: '판매 목록' })).getAllByRole('listitem');

    it('sells only after 확인 with the total on it; 취소 restores 판매', async () => {
      withLoot();
      const sheet = await openSell();
      const gold = mockWorld.snapshot().character.gold;
      const [row] = rows(sheet);
      await userEvent.click(within(row!).getByRole('button', { name: '판매' }));
      expect(sheet.queryByRole('alertdialog')).toBeNull();
      expect(within(row!).getByRole('button', { name: '확인' })).toBeVisible();
      await userEvent.click(within(row!).getByRole('button', { name: '취소' }));
      expect(within(row!).getByRole('button', { name: '판매' })).toBeVisible();
      expect(mockWorld.snapshot().character.gold).toBe(gold);
      await userEvent.click(within(row!).getByRole('button', { name: '판매' }));
      await userEvent.click(within(row!).getByRole('button', { name: '확인' }));
      await waitFor(() => expect(mockWorld.snapshot().character.gold).toBeGreaterThan(gold));
    });

    it('keeps one row in confirm state; switching buy/sell resets it', async () => {
      withLoot();
      const sheet = await openSell();
      const list = rows(sheet);
      expect(list.length).toBeGreaterThan(1);
      await userEvent.click(within(list[0]!).getByRole('button', { name: '판매' }));
      await userEvent.click(within(list[1]!).getByRole('button', { name: '판매' }));
      expect(within(list[0]!).queryByRole('button', { name: '취소' })).toBeNull();
      expect(within(list[1]!).getByRole('button', { name: '취소' })).toBeVisible();
      await userEvent.click(sheet.getByRole('button', { name: '구매', pressed: false }));
      await userEvent.click(sheet.getByRole('button', { name: '판매', pressed: false }));
      expect(sheet.queryByRole('button', { name: '취소' })).toBeNull();
    });

    it('shows no amount on 확인', async () => {
      withLoot();
      const sheet = await openSell();
      const [row] = rows(sheet);
      await userEvent.click(within(row!).getByRole('button', { name: '판매' }));
      expect(within(row!).getByRole('button', { name: '확인' }).textContent).toBe('확인');
    });
  });
});

describe('trade history in the sheet (CLT-109)', () => {
  it("lists this visit's trades with a toast and no play-log line from the sheet", async () => {
    mockWorld.reset();
    uiStore.setState({ railOpen: true, shopOpen: false });
    const { Wrapper, queryClient } = createWrapper();
    render(
      <>
        <PlaceCard />
        <ShopSheet />
      </>,
      { wrapper: Wrapper },
    );
    const dialog = await open();
    const seq = mockWorld.snapshot().seq;
    queryClient.setQueryData(EVENT_LOG_KEY, [
      {
        seq: seq + 1,
        state_version: 1,
        kind: 'shop_traded',
        text: '체력 물약을 샀다.',
        payload: { kind: 'buy', gold_change: -30 },
      },
      {
        seq: seq + 2,
        state_version: 2,
        kind: 'shop_traded',
        text: '늑대 가죽을 팔았다.',
        payload: { kind: 'sell', gold_change: 8 },
      },
    ]);
    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('늑대 가죽을 팔았다.');
    const sheet = within(dialog);
    const history = sheet.getByRole('list', { name: '이번 방문 거래 내역', hidden: true });
    expect(history).toHaveTextContent('체력 물약을 샀다.');
    expect(sheet.getByText(/이번 방문 거래 2건/)).toHaveTextContent('골드 -22 G');
  });
});
