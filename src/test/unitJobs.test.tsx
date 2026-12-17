import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ERROR_STATUS } from '@/domain/actions';
import type { Unit } from '@/domain/army';
import { jobView } from '@/domain/jobView';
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
import unmet from './fixtures/server-jobs/rejected_promote_condition_unmet.json';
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
      canPromote: false,
    });
    expect(v.promotion?.reason).toBe('승전이 모자라요 (150회 필요)');
    expect(v.promotion?.conditions.map((c) => [c.label, c.text, c.met])).toEqual([
      ['레벨', '120 / 100', true],
      ['승전', '96 / 150회', false],
      ['복무 일수', '14 / 20일', false],
      ['검 근접 적중', '820 / 1,500회', false],
      ['사기', '72 / 60', true],
      ['최근 이탈', '없음', true],
    ]);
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
      payload: { unit_id: 7, from_job: 'sword_1', to_job: 'sword_2', gold_spent: 0 },
    });
    expect(action).toMatchObject({ action_id: 'promote_unit', target_id: '7' });
    for (const r of [lowLevel, unmet, rarityCap]) {
      expect(ERROR_STATUS[r.code as keyof typeof ERROR_STATUS]).toBe(422);
    }
  });
});

describe('promotion on the army card', () => {
  it('shows the job line, tier and next step with condition progress; a blocked step has a reason and no press', () => {
    mountArmy(unit);
    const job = screen.getByRole('group', { name: '약탈병 직업' });
    expect(job).toHaveTextContent('검사');
    expect(job).toHaveTextContent('1단계 / 최대 3단계');
    expect(job).toHaveTextContent('다음: 기사');
    expect(job).not.toHaveTextContent(' G');
    const conditions = within(job).getByRole('list', { name: '약탈병 승급 조건' });
    expect(within(conditions).getAllByRole('listitem')).toHaveLength(6);
    expect(within(conditions).getByRole('progressbar', { name: '승전 진행' })).toHaveAttribute(
      'aria-valuenow',
      '64',
    );
    expect(conditions).toHaveTextContent('검 근접 적중');
    expect(within(job).getByRole('button', { name: /승급/ })).toBeDisabled();
    expect(job).toHaveTextContent('승전이 모자라요');
  });

  it('asks first (no gold) and sends promote_unit only after the confirm', async () => {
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
    expect(ask).not.toHaveTextContent('G');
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

describe('tavern: nothing before, reveal after (owner decision 2026-12-17)', () => {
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

  it('shows no odds and no candidate rarity or job, even if an older server sends them', () => {
    open({
      ...mockWorld.snapshot(),
      tavern: tavernView as unknown as NonNullable<WorldSnapshot['tavern']>,
    });
    expect(screen.queryByRole('region', { name: /확률/ })).toBeNull();
    expect(screen.queryByText(/%/)).toBeNull();
    const row = screen.getAllByRole('listitem').find((li) => li.textContent?.includes('약탈병'))!;
    expect(row).not.toHaveTextContent(/희귀|영웅|전설|검사/);
  });

  it('a candidate without stats (new server) renders name, fee and wage', () => {
    const snap = mockWorld.snapshot();
    open(snap);
    for (const c of snap.tavern!.candidates) expect(c).not.toHaveProperty('stats');
    expect(screen.getAllByText('방패병').length).toBeGreaterThan(0);
    expect(screen.queryByText(/HP \d/)).toBeNull();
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

describe('promotion conditions (D-147)', () => {
  const finalTier = {
    ...unit,
    job: {
      ...unit.job!,
      line: 'magic',
      next: {
        ...unit.job!.next!,
        blocked_reason: 'needs_boss_fight',
        progress: {
          ...unit.job!.next!.progress,
          lapse_free: false,
          boss_fights: { current: 0, required: 1 },
        },
      },
    },
  } as Unit;

  it('adds the boss fight on the final step and a yes/no for the recent lapse', () => {
    const rows = jobView(finalTier)!.promotion!.conditions;
    expect(rows.map((r) => r.id)).toEqual([
      'level',
      'wins',
      'service_days',
      'line_count',
      'morale',
      'lapse_free',
      'boss_fights',
    ]);
    expect(rows[3]!.label).toBe('마법 스킬 사용');
    expect(rows[5]).toMatchObject({ met: false, text: '최근 이탈 있음' });
    expect(rows[6]).toMatchObject({ text: '0 / 1회', met: false });
    expect(jobView(finalTier)!.promotion!.reason).toBe('마지막 단계는 보스전에 함께 나서야 해요');
  });

  it('words every blocked reason and keeps unknown ones generic', () => {
    const reasons = [
      'not_enough_service',
      'line_count_too_low',
      'morale_too_low',
      'recent_lapse',
      'something_new',
    ];
    const texts = reasons.map(
      (r) =>
        jobView({ job: { ...unit.job!, next: { ...unit.job!.next!, blocked_reason: r } } })!
          .promotion!.reason,
    );
    expect(texts[0]).toBe('복무 일수가 모자라요 (20일 필요)');
    expect(texts[1]).toBe('주특기 횟수가 모자라요 (1,500회 필요)');
    expect(texts[2]).toBe('사기가 낮아요 (60 이상 필요)');
    expect(texts[3]).toContain('이탈');
    expect(texts[4]).toBe('지금은 승급할 수 없어요');
  });

  it('the mock refuses an unmet condition with PROMOTE_CONDITION_UNMET and promotes without gold', () => {
    mockWorld.reset();
    const state = mockWorld['ctx'].state;
    const u = structuredClone(unit);
    u.id = 77;
    u.level = 120;
    u.morale = 80;
    state.units.push(u);
    const send = (key: string) =>
      mockWorld.submit({
        action_id: 'promote_unit',
        target_id: '77',
        expected_state_version: mockWorld.snapshot().state_version,
        idempotency_key: key,
      });
    const gold = state.character.gold;
    mockWorld.setUnitService(77, { battles_won: 10, service_days: 30, line_count: 2000 });
    const refused = send('k1');
    expect(refused.status).toBe(422);
    expect(refused.body).toMatchObject({ code: 'PROMOTE_CONDITION_UNMET' });
    mockWorld.setUnitService(77, { battles_won: 150, service_days: 30, line_count: 2000 });
    expect(send('k2').status).toBe(200);
    expect(state.character.gold).toBe(gold);
    expect(mockWorld.events.at(-1)).toMatchObject({
      kind: 'unit_promoted',
      payload: { gold_spent: 0 },
    });
  });
});
