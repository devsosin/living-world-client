import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WorldEvent } from '@/domain/events';
import { http, HttpResponse } from 'msw';
import { server } from '@/infrastructure/mocks/server';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { AbilitySheet } from '@/ui/features/character/stats/AbilitySheet';
import { StatPointsNotice } from '@/ui/features/character/stats/StatPointsNotice';
import { EVENT_LOG_KEY } from '@/ui/hooks/useEventLog';
import { SNAPSHOT_KEY } from '@/ui/hooks/useSnapshot';

describe('ability sheet (CLT-153, design/33)', () => {
  beforeEach(() => {
    mockWorld.reset();
    uiStore.setState({ sheetTab: 'status', mobileTab: 'play' });
  });

  function mount(withNotice = false) {
    const { Wrapper, queryClient } = createWrapper();
    render(
      <Wrapper>
        {withNotice && <StatPointsNotice />}
        <AbilitySheet />
      </Wrapper>,
    );
    return {
      queryClient,
      refetch: () => queryClient.invalidateQueries({ queryKey: SNAPSHOT_KEY }),
    };
  }
  const row = (name: string) =>
    within(screen.getByRole('list', { name: '스탯' }))
      .getByText(name)
      .closest('li') as HTMLElement;

  it('lists the four stats with their makeup and the unspent points', async () => {
    mount();
    const list = await screen.findByRole('list', { name: '스탯' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
    expect(row('힘')).toHaveTextContent('12');
    expect(row('힘')).toHaveTextContent('직업 6 · 성장 +6');
    expect(screen.getByLabelText('남은 스탯 포인트 3개')).toBeInTheDocument();
  });

  it('opens a breakdown that adds up to the attribute', async () => {
    const user = userEvent.setup();
    mount();
    await screen.findByRole('list', { name: '스탯' });
    await user.click(screen.getByRole('button', { name: /^공격\s*\d/ }));
    expect(screen.getByText(/공격 16 =/)).toHaveTextContent('힘 기본식 +14 + 장비 낡은 검 +2');
  });

  it('lists crit, move and attack speed with their units and ignores unknown ids', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('*/api/worlds/:id/snapshot', () => {
        const snap = mockWorld.snapshot();
        snap.character.attributes = [
          ...(snap.character.attributes ?? []),
          { id: 'luck', value: 7, parts: [] },
        ];
        return HttpResponse.json(snap);
      }),
    );
    mount();
    await screen.findByRole('list', { name: '스탯' });
    expect(screen.queryByText('luck')).toBeNull();
    expect(screen.getByRole('button', { name: /^치명타 확률\s*\d+(\.\d)?%/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^이동 속도\s*\d+%/ }));
    expect(screen.getByText(/이동 속도 \d+% =/)).toHaveTextContent('민첩 기본식 +');
    expect(screen.getByRole('button', { name: /^공격 속도\s*\d+%/ })).toBeInTheDocument();
  });

  it('sends nothing before the confirm, then spends the points and shows the confirmed stat', async () => {
    const user = userEvent.setup();
    mount();
    await screen.findByRole('list', { name: '스탯' });
    await user.click(screen.getByRole('button', { name: '힘 올리기' }));
    const panel = screen.getByRole('group', { name: '힘 배분' });
    expect(within(panel).getByText('한 번 올린 스탯은 되돌릴 수 없습니다.')).toBeInTheDocument();
    expect(within(panel).getByLabelText('이 배분의 효과')).toHaveTextContent('공격 16 → 17 (+1)');
    expect(mockWorld.snapshot().character.unspent_points).toBe(3);
    await user.click(within(panel).getByRole('button', { name: '확인' }));
    await waitFor(() => expect(screen.getByLabelText('남은 스탯 포인트 2개')).toBeInTheDocument());
    expect(row('힘')).toHaveTextContent('13');
    expect(screen.queryByRole('group', { name: '힘 배분' })).toBeNull();
  });

  it('allocates one point at a time, however many are waiting (no bulk controls)', async () => {
    const user = userEvent.setup();
    mockWorld.gainLevels(100);
    mount();
    await screen.findByLabelText('남은 스탯 포인트 103개');
    await user.click(screen.getByRole('button', { name: '체력 올리기' }));
    const panel = screen.getByRole('group', { name: '체력 배분' });
    expect(
      within(panel)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['확인', '취소']);
    expect(within(panel).queryByRole('spinbutton')).toBeNull();
    expect(within(panel).getByLabelText('이 배분의 효과')).toHaveTextContent('최대 HP');
    await user.click(within(panel).getByRole('button', { name: '확인' }));
    await screen.findByLabelText('남은 스탯 포인트 102개');
    expect(row('체력')).toHaveTextContent('86');
  });

  it('shows the four stats in one row, disabled without points, and Esc closes the popup', async () => {
    const user = userEvent.setup();
    const { refetch } = mount();
    await screen.findByRole('list', { name: '스탯' });
    expect(screen.getByRole('list', { name: '스탯' })).toHaveClass('grid-cols-4');
    await user.click(screen.getByRole('button', { name: '힘 올리기' }));
    expect(screen.getByRole('group', { name: '힘 배분' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('group', { name: '힘 배분' })).toBeNull();
    for (let i = 0; i < 3; i += 1) {
      mockWorld.submit({
        action_id: 'allocate_stat',
        target_id: 'str',
        expected_state_version: mockWorld.snapshot().state_version,
        idempotency_key: `zero-${i}`,
      });
    }
    await refetch();
    await waitFor(() => expect(screen.getByRole('button', { name: '힘 올리기' })).toBeDisabled());
    expect(screen.getByLabelText('남은 스탯 포인트 0개')).toBeInTheDocument();
  });

  it('disables allocation in battle and says why', async () => {
    mockWorld['ctx'].state.encounter = { kind: 'monster' } as never;
    mount();
    expect(await screen.findByRole('note')).toHaveTextContent('전투 중에는');
    expect(screen.getByRole('button', { name: '힘 올리기' })).toBeDisabled();
  });

  it('shows the server rejection when the confirm is refused', async () => {
    const user = userEvent.setup();
    mount();
    await screen.findByRole('list', { name: '스탯' });
    await user.click(screen.getByRole('button', { name: '민첩 올리기' }));
    // The server's state moved on (battle) between the snapshot and the confirm.
    mockWorld['ctx'].state.encounter = { kind: 'monster' } as never;
    await user.click(screen.getByRole('button', { name: '확인' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('전투 중');
  });

  it('shows the effect the server computed, not a client formula', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/worlds/:worldId/allocation_preview', () =>
        HttpResponse.json({
          unspent_points: 3,
          state_version: 1,
          stats: [{ stat: 'str', attributes: [{ id: 'attack', before: 100, after: 107 }] }],
        }),
      ),
    );
    mount();
    await screen.findByRole('list', { name: '스탯' });
    await user.click(screen.getByRole('button', { name: '힘 올리기' }));
    const panel = screen.getByRole('group', { name: '힘 배분' });
    expect(await within(panel).findByLabelText('이 배분의 효과')).toHaveTextContent(
      '공격 100 → 107 (+7)',
    );
  });

  it('still lets the player confirm when the preview fails', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(
        '/api/worlds/:worldId/allocation_preview',
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    mount();
    await screen.findByRole('list', { name: '스탯' });
    await user.click(screen.getByRole('button', { name: '힘 올리기' }));
    const panel = screen.getByRole('group', { name: '힘 배분' });
    expect(await within(panel).findByRole('alert')).toHaveTextContent('효과를 불러오지 못했습니다');
    expect(within(panel).getByRole('button', { name: '확인' })).toBeEnabled();
  });

  it('the notice counts the points once for a jump of many levels and opens the sheet', async () => {
    const user = userEvent.setup();
    mockWorld.gainLevels(30);
    const { queryClient } = mount(true);
    queryClient.setQueryData<WorldEvent[]>(EVENT_LOG_KEY, [...(mockWorld.events as WorldEvent[])]);
    const notice = await screen.findByRole('status');
    expect(notice).toHaveTextContent('스탯 포인트 33개');
    expect(notice).toHaveTextContent('한 번에 +30');
    await user.click(within(notice).getByRole('button', { name: '능력 화면' }));
    expect(uiStore.getState()).toMatchObject({ sheetTab: 'stats', mobileTab: 'character' });
  });

  it('has no notice without points', async () => {
    const { refetch } = mount(true);
    await screen.findByRole('list', { name: '스탯' });
    expect(screen.getByRole('status')).toBeInTheDocument();
    for (let i = 0; i < 3; i += 1) {
      mockWorld.submit({
        action_id: 'allocate_stat',
        target_id: 'str',
        expected_state_version: mockWorld.snapshot().state_version,
        idempotency_key: `spend-${i}`,
      });
    }
    await refetch();
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  });
});
