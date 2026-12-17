import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { GrowthNotice } from '@/ui/features/character/stats/GrowthNotice';
import { AbilitySheet } from '@/ui/features/character/stats/AbilitySheet';
import { EVENT_LOG_KEY } from '@/ui/hooks/useEventLog';
import type { WorldEvent } from '@/domain/events';

describe('training screen (CLT-271, CLT-279)', () => {
  beforeEach(() => {
    mockWorld.reset();
    uiStore.setState({ sheetTab: 'status', mobileTab: 'play' });
  });

  function mount() {
    const { Wrapper, queryClient } = createWrapper();
    render(
      <Wrapper>
        <GrowthNotice />
        <AbilitySheet />
      </Wrapper>,
    );
    return queryClient;
  }

  it('shows each stat bar, the level cap and today’s turns left', async () => {
    mount();
    const list = await screen.findByRole('list', { name: '수련 진행' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
    const str = within(list).getAllByRole('listitem')[0]!;
    expect(str).toHaveTextContent('+1 까지 40%');
    expect(str).toHaveTextContent('수련 +0 / 상한 1 · 오늘 남은 횟수 1');
    expect(within(str).getByRole('progressbar', { name: '힘 수련' })).toHaveAttribute(
      'aria-valuenow',
      '40',
    );
  });

  it('lists the passive tiers with their counters', async () => {
    mount();
    const list = await screen.findByRole('list', { name: '단련 단계' });
    expect(list).toHaveTextContent('걷기');
    expect(list).toHaveTextContent('2/5단계');
    expect(list).toHaveTextContent('640 / 1,800');
  });

  it('toggles the auto training and shows the server summary, then why it stopped', async () => {
    const user = userEvent.setup();
    const qc = mount();
    await user.click(await screen.findByRole('button', { name: '자동 수련 시작' }));
    const summary = await screen.findByRole('status', { name: '자동 수련 요약' });
    expect(summary).toHaveTextContent('자동 수련 중');
    expect(summary).toHaveTextContent('타격 0번 · 아직 오른 스탯 없음');
    expect(summary).toHaveTextContent('남은 스태미나');
    act(() => {
      mockWorld.tickAutoTraining(5);
    });
    act(() => {
      qc.invalidateQueries();
    });
    await waitFor(() =>
      expect(screen.getByRole('status', { name: '자동 수련 요약' })).toHaveTextContent('타격 5번'),
    );
    await user.click(screen.getByRole('button', { name: '자동 수련 멈추기' }));
    const stopEvent = mockWorld.events.filter((e) => e.kind === 'training_progress').at(-1)!;
    expect(stopEvent.payload).toMatchObject({ stopped: 'manual', hits: 5 });
    act(() => {
      qc.setQueryData<WorldEvent[]>(EVENT_LOG_KEY, [stopEvent]);
    });
    const done = await screen.findByRole('status', { name: '자동 수련 결과' });
    expect(done).toHaveTextContent('타격 5번');
    expect(done).toHaveTextContent('직접 멈췄다');
    expect(screen.getByRole('button', { name: '자동 수련 시작' })).toBeEnabled();
  });

  it('never answers 409 to the toggles even when the state version moved', async () => {
    const res = mockWorld.submit({
      action_id: 'start_training',
      expected_state_version: -1,
      idempotency_key: 'k-start',
    });
    expect(res.status).toBe(200);
    const stop = mockWorld.submit({
      action_id: 'stop_training',
      expected_state_version: -1,
      idempotency_key: 'k-stop',
    });
    expect(stop.status).toBe(200);
  });

  it('says why the training is unavailable and keeps the button off', async () => {
    mockWorld['ctx'].state.encounter = { kind: 'monster' } as never;
    mount();
    expect(await screen.findByRole('button', { name: '자동 수련 시작' })).toBeDisabled();
    expect(screen.getByText(/훈련장이 있는 정착지에 가만히/)).toBeInTheDocument();
  });

  it('announces a passive tier but not events from before the page opened', async () => {
    const qc = mount();
    await screen.findByRole('list', { name: '수련 진행' });
    const seq = mockWorld.snapshot().seq;
    const old: WorldEvent = {
      seq: seq - 1,
      state_version: 1,
      text: '옛 단련',
      kind: 'passive_level_up',
      payload: { passive: 'walking', level: 2 },
    };
    const fresh: WorldEvent = { ...old, seq: seq + 1, text: '걷기 단련이 올랐다. (3단계)' };
    act(() => {
      qc.setQueryData<WorldEvent[]>(EVENT_LOG_KEY, [old, fresh]);
    });
    const note = await screen.findByRole('status');
    expect(note).toHaveTextContent('걷기 단련이 올랐다. (3단계)');
    expect(note).not.toHaveTextContent('옛 단련');
  });

  it('lists the moved attributes of an allocation with their units, skipping unchanged ones', async () => {
    const qc = mount();
    await screen.findByRole('list', { name: '수련 진행' });
    const seq = mockWorld.snapshot().seq;
    const event: WorldEvent = {
      seq: seq + 1,
      state_version: 1,
      text: '민첩 +1. 되돌릴 수 없다.',
      kind: 'stat_allocated',
      payload: {
        stat: 'agi',
        unspent_points: 0,
        changes: [
          { id: 'evasion', before: 7, after: 8 },
          { id: 'crit_chance', before: 70, after: 130 },
          { id: 'move_speed', before: 105, after: 106 },
          { id: 'attack_speed', before: 102, after: 102 },
        ],
      },
    };
    act(() => {
      qc.setQueryData<WorldEvent[]>(EVENT_LOG_KEY, [event]);
    });
    const list = await screen.findByRole('list', { name: '바뀐 능력치' });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      '회피 7 → 8 (+1)',
      '치명타 확률 0.7% → 1.3% (+0.6%)',
      '이동 속도 105% → 106% (+1%)',
    ]);
  });
});
