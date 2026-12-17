import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ERROR_STATUS } from '@/domain/actions';
import type { Unit } from '@/domain/army';
import { jobView, oddsText } from '@/domain/jobView';
import type { WorldSnapshot } from '@/domain/snapshot';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { decodeEvent } from '@/infrastructure/realtime/decode';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { ArmySummary } from '@/ui/features/character/ArmySummary';
import { TavernBody } from '@/ui/features/tavern/TavernSheet';
import { SNAPSHOT_KEY } from '@/ui/hooks/useSnapshot';
import action from './fixtures/server-jobs/action_promote_unit.json';
import promoted from './fixtures/server-jobs/event_unit_promoted.json';
import lowLevel from './fixtures/server-jobs/rejected_promote_level_too_low.json';
import noGold from './fixtures/server-jobs/rejected_promote_not_enough_gold.json';
import rarityCap from './fixtures/server-jobs/rejected_promote_rarity_cap.json';
import tavernView from './fixtures/server-jobs/tavern_view.json';
import unitWithJob from './fixtures/server-jobs/unit_view_with_job.json';

const unit = unitWithJob as unknown as Unit;
const ready: Unit = {
  ...unit,
  job: { ...unit.job!, next: { ...unit.job!.next!, can_promote: true, blocked_reason: undefined } },
};

function mountArmy(u: Unit, offered: 'promote_unit'[] = ['promote_unit'], inBattle = false) {
  const { Wrapper, queryClient } = createWrapper();
  queryClient.setQueryData(SNAPSHOT_KEY, mockWorld.snapshot());
  return render(
    <Wrapper>
      <ArmySummary army={{ units: [u] }} offered={offered} inBattle={inBattle} />
    </Wrapper>,
  );
}

describe('unit job contract (server fixtures #408, design/33 D-139)', () => {
  it('reads line, tier and the blocked next step as the server sends them', () => {
    const v = jobView(unit)!;
    expect(v).toMatchObject({ name: '검사', tier: 1, maxTier: 3, tierText: '1단계 / 최대 3단계' });
    expect(v.promotion).toMatchObject({
      toName: '기사',
      minLevel: 100,
      cost: 960,
      canPromote: false,
    });
    expect(v.promotion?.reason).toBe('골드가 모자라요 (960 G 필요)');
    const low = jobView({
      job: { ...unit.job!, next: { ...unit.job!.next!, blocked_reason: 'level_too_low' } },
    });
    expect(low?.promotion?.reason).toBe('레벨 100부터 승급할 수 있어요');
    expect(jobView({ ...unit, job: undefined })).toBeNull();
    expect(jobView({ job: { ...unit.job!, next: undefined } })?.promotion).toBeNull();
  });

  it('the event decodes, the action sends only the unit id, refusals map to 422', () => {
    expect(decodeEvent(promoted)).toMatchObject({
      kind: 'unit_promoted',
      payload: { unit_id: 7, from_job: 'sword_1', to_job: 'sword_2', gold_spent: 960 },
    });
    expect(action).toMatchObject({ action_id: 'promote_unit', target_id: '7' });
    for (const r of [lowLevel, noGold, rarityCap]) {
      expect(ERROR_STATUS[r.code as keyof typeof ERROR_STATUS]).toBe(422);
    }
  });
});

describe('promotion on the army card', () => {
  it('shows the job line, tier and next step with cost; a blocked step has a reason and no press', () => {
    mountArmy(unit);
    const job = screen.getByRole('group', { name: '약탈병 직업' });
    expect(job).toHaveTextContent('검사');
    expect(job).toHaveTextContent('1단계 / 최대 3단계');
    expect(job).toHaveTextContent('다음: 기사 · Lv 100 이상');
    expect(job).toHaveTextContent('960 G');
    expect(within(job).getByRole('button', { name: /승급/ })).toBeDisabled();
    expect(job).toHaveTextContent('골드가 모자라요');
  });

  it('asks with the cost first and sends promote_unit only after the confirm', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    const submit = mockWorld.submit.bind(mockWorld);
    vi.spyOn(mockWorld, 'submit').mockImplementation((req) => {
      sent.push(req);
      return submit(req);
    });
    mountArmy(ready);
    await user.click(screen.getByRole('button', { name: /승급/ }));
    expect(sent).toHaveLength(0);
    const ask = screen.getByRole('group', { name: '약탈병 승급 확인' });
    expect(ask).toHaveTextContent('검사 → 기사');
    expect(ask).toHaveTextContent('960 G');
    expect(ask).toHaveTextContent('되돌릴 수 없습니다');
    await user.click(within(ask).getByRole('button', { name: '기사 승급 확정' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ action_id: 'promote_unit', target_id: '7' });
    vi.restoreAllMocks();
  });

  it('cancel sends nothing; in battle or without the offered action it cannot be pressed', async () => {
    const user = userEvent.setup();
    const { unmount } = mountArmy(ready);
    await user.click(screen.getByRole('button', { name: /승급/ }));
    await user.click(screen.getByRole('button', { name: '취소' }));
    expect(screen.getByRole('button', { name: /승급/ })).toBeEnabled();
    unmount();
    mountArmy(ready, [], false);
    expect(screen.getByRole('button', { name: /승급/ })).toBeDisabled();
    expect(screen.getByText('지금은 승급할 수 없어요')).toBeInTheDocument();
  });

  it('the line end says so and offers nothing; a unit without a job draws no block', () => {
    const { unmount } = mountArmy({ ...unit, job: { ...unit.job!, tier: 3, next: undefined } });
    expect(screen.getByText('더 올릴 단계가 없어요')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /승급/ })).toBeNull();
    unmount();
    mountArmy({ ...unit, job: undefined, job_id: undefined });
    expect(screen.queryByRole('group', { name: /직업/ })).toBeNull();
  });
});

describe('tavern: odds before, reveal after (owner decision 2026-12-17)', () => {
  beforeEach(() => {
    mockWorld.reset();
    mockWorld.setProgress(4, 500);
    uiStore.setState({ tavernOpen: true });
  });

  function open(data: WorldSnapshot) {
    const { Wrapper, queryClient } = createWrapper();
    queryClient.setQueryData(SNAPSHOT_KEY, data);
    return { queryClient, ...render(<TavernBody data={data} />, { wrapper: Wrapper }) };
  }

  it('shows the odds table and never a candidate rarity or job, even if the server sends them', () => {
    const data: WorldSnapshot = {
      ...mockWorld.snapshot(),
      tavern: {
        ...(tavernView as unknown as NonNullable<WorldSnapshot['tavern']>),
        rarity_odds: mockWorld.snapshot().tavern!.rarity_odds,
      },
    };
    open(data);
    const odds = screen.getByRole('region', { name: '희귀도 확률' });
    expect(odds).toHaveTextContent('일반 75%');
    expect(odds).toHaveTextContent('전설 0.5%');
    const row = screen.getAllByRole('listitem').find((li) => li.textContent?.includes('약탈병'))!;
    expect(row).not.toHaveTextContent(/희귀|영웅|전설|검사/);
    expect(oddsText({ rarity: 'epic', permille: 45 })).toBe('영웅 4.5%');
  });

  it('hides the table when the server sends no odds', () => {
    const snap = mockWorld.snapshot();
    open({ ...snap, tavern: { ...snap.tavern!, rarity_odds: undefined } });
    expect(screen.queryByRole('region', { name: '희귀도 확률' })).toBeNull();
  });

  it('after a confirmed hire the new unit is revealed with rarity and job', async () => {
    const user = userEvent.setup();
    const { rerender } = open(mockWorld.snapshot());
    await user.click(screen.getByRole('button', { name: /고용.*방패병/ }));
    await waitFor(() => expect(mockWorld.snapshot().army.units).toHaveLength(1));
    expect(screen.queryByRole('status', { name: /고용 결과/ })).toBeNull();
    rerender(<TavernBody data={mockWorld.snapshot()} />);
    const reveal = await screen.findByRole('status', { name: '방패병 고용 결과' });
    expect(reveal).toHaveTextContent('희귀도 희귀');
    expect(reveal).toHaveTextContent('직업 검사');
    await user.click(within(reveal).getByRole('button', { name: '확인' }));
    expect(screen.queryByRole('status', { name: /고용 결과/ })).toBeNull();
  });
});
