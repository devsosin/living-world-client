import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { Unit } from '@/domain/army';
import { unitAllocationBlock, unitSheetView, unitRarityLabel } from '@/domain/unitStatView';
import { decodeEvent } from '@/infrastructure/realtime/decode';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { SNAPSHOT_KEY } from '@/ui/hooks/useSnapshot';
import { server } from '@/infrastructure/mocks/server';
import { createWrapper } from '@/test/queryWrapper';
import { ArmySummary } from '@/ui/features/character/ArmySummary';
import event from './fixtures/server-stats/event_unit_stat_allocated.json';
import sheet from './fixtures/server-stats/unit_sheet_view.json';
import action from './fixtures/server-stats/action_allocate_unit_stat.json';
import capped from './fixtures/server-stats/rejected_unit_stat_capped.json';

const unit = sheet as unknown as Unit;
const mount = (
  u: Unit,
  offered: 'allocate_unit_stat'[] = ['allocate_unit_stat'],
  inBattle = false,
) => {
  const { Wrapper, queryClient } = createWrapper();
  queryClient.setQueryData(SNAPSHOT_KEY, mockWorld.snapshot());
  return render(
    <Wrapper>
      <ArmySummary army={{ units: [u] }} offered={offered} inBattle={inBattle} />
    </Wrapper>,
  );
};

describe('unit stat contract (server fixtures, design/33 D-131)', () => {
  it('the unit sheet reads as the server sends it', () => {
    const v = unitSheetView(unit)!;
    expect(v.rarityLabel).toBe('영웅');
    expect(v.unspent).toBe(8);
    expect(v.stats.map((s) => s.id)).toEqual(['str', 'vit', 'agi', 'int']);
    expect(v.stats[1]!.composition).toBe('기본 11 · 성장 +13 · 배분 +2');
    for (const s of v.stats) expect(s.total).toBe(s.base + s.growth + s.allocated);
  });

  it('the event decodes and the action carries the stat in choice_id, one point', () => {
    expect(decodeEvent(event)).toMatchObject({
      kind: 'unit_stat_allocated',
      payload: { unit_id: 7, stat: 'vit', unspent_points: 7 },
    });
    expect(action).toMatchObject({ target_id: '7', choice_id: 'vit' });
    expect(action).not.toHaveProperty('amount');
    expect(capped.code).toBe('INVALID_ACTION');
  });

  it('a unit without a sheet shows nothing and rarity names stay plain', () => {
    expect(unitSheetView({ ...unit, stat_entries: undefined })).toBeNull();
    expect(unitRarityLabel('legendary')).toBe('전설');
    expect(unitRarityLabel('mythic')).toBe('일반');
    expect(unitAllocationBlock({ inBattle: true, offered: [] }, unit)).toMatch(/전투 중/);
    expect(unitAllocationBlock({ inBattle: false, offered: [] }, unit)).toMatch(/지금은/);
    expect(
      unitAllocationBlock({ inBattle: false, offered: ['allocate_unit_stat'] }, unit),
    ).toBeNull();
  });
});

describe('unit stat sheet on the army card', () => {
  it('shows rarity, points, caps and the makeup of each stat', () => {
    mount(unit);
    expect(screen.getByLabelText('희귀도 영웅')).toBeInTheDocument();
    expect(screen.getByLabelText('남은 스탯 포인트 8개')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: '방패병 스탯' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
    expect(within(list).getByText('체력').closest('li')).toHaveTextContent(/26.*상한 28/);
  });

  it('asks for a confirm before sending one point for the unit', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    server.use(
      http.post('*/api/worlds/:id/actions', async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ status: 'accepted' }, { status: 200 });
      }),
    );
    mount(unit);
    await user.click(screen.getByRole('button', { name: '방패병 체력 올리기' }));
    expect(sent).toHaveLength(0);
    const group = screen.getByRole('group', { name: '방패병 체력 배분' });
    expect(group).toHaveTextContent('되돌릴 수 없습니다');
    await user.click(within(group).getByRole('button', { name: '체력 +1 확정' }));
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      action_id: 'allocate_unit_stat',
      target_id: '7',
      choice_id: 'vit',
    });
    expect(sent[0]).not.toHaveProperty('amount');
  });

  it('disables the plus in battle and at a capped stat', () => {
    const cappedUnit: Unit = {
      ...unit,
      stat_entries: unit.stat_entries!.map((s) => (s.id === 'str' ? { ...s, capped: true } : s)),
    };
    const { unmount } = mount(cappedUnit);
    expect(screen.getByRole('button', { name: '방패병 힘 올리기' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '방패병 체력 올리기' })).toBeEnabled();
    unmount();
    mount(unit, [], true);
    expect(screen.getByText('전투 중에는 스탯을 올릴 수 없습니다.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '방패병 체력 올리기' })).toBeDisabled();
  });

  it('draws no stat block for a unit without a sheet', () => {
    mount({ ...unit, stat_entries: undefined, rarity: undefined });
    expect(screen.queryByText('스탯')).toBeNull();
    expect(screen.queryByLabelText(/희귀도/)).toBeNull();
  });
});
