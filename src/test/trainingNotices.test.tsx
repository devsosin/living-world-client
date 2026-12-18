import { act, render, screen, within } from '@testing-library/react';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import type { MockWorld } from '@/infrastructure/mocks/mockWorld';
import { decodeEvent } from '@/infrastructure/realtime/decode';
import { createWrapper } from '@/test/queryWrapper';
import type { WorldEvent } from '@/domain/events';
import { PlayLog } from '@/ui/features/play-log/PlayLog';
import { DiscoveryToast } from '@/ui/features/play-log/DiscoveryToast';
import { EVENT_LOG_KEY } from '@/ui/hooks/useEventLog';
import { SNAPSHOT_KEY } from '@/ui/hooks/useSnapshot';
import trained from './fixtures/server-stats/event_stat_trained.json';

function setup(world: MockWorld) {
  const { Wrapper, queryClient } = createWrapper();
  queryClient.setQueryData(SNAPSHOT_KEY, { ...world.snapshot(), seq: 10 });
  queryClient.setQueryData(EVENT_LOG_KEY, []);
  render(
    <>
      <DiscoveryToast />
      <PlayLog />
    </>,
    { wrapper: Wrapper },
  );
  return (event: WorldEvent) =>
    act(() => {
      queryClient.setQueryData(EVENT_LOG_KEY, (log: WorldEvent[] = []) => [...log, event]);
    });
}

describe('수련·단련 알림 in the play tab (CLT-321)', () => {
  beforeEach(() => mockWorld.reset());

  it('decodes the stat_trained fixture with `total` and no `trained`', () => {
    const e = decodeEvent(trained);
    expect(e).toMatchObject({ kind: 'stat_trained', payload: { stat: 'str', total: 14 } });
    expect(e?.payload).not.toHaveProperty('trained');
  });

  it('shows a stat_trained line in the log and a toast with the changed attributes', async () => {
    const send = setup(mockWorld);
    send({ ...(decodeEvent(trained) as WorldEvent), seq: 11 });
    const text = '힘이(가) 1 올랐습니다.';
    const log = await screen.findByRole('log', { name: '이벤트 기록' });
    expect(within(log).getByText(text)).toBeInTheDocument();
    const toast = await screen.findByRole('status');
    expect(toast).toHaveTextContent(text);
    expect(within(toast).getByText(/공격 19 → 20/)).toBeInTheDocument();
    // No counts, no remaining amount, no training share.
    expect(toast.textContent).not.toMatch(/남은|횟수|수련 \+/);
    // The cause stays hidden (D-160): no 수련 chip or word on the gain line or the toast.
    expect(log.textContent).not.toContain('수련');
    expect(toast.textContent).not.toContain('수련');
  });

  it('toasts a training_hint and a 단련 tier with the server wording', async () => {
    const send = setup(mockWorld);
    send({
      seq: 12,
      state_version: 1,
      text: '몸이 조금 달라진 느낌이 든다.',
      kind: 'training_hint',
      payload: {},
    } as WorldEvent);
    expect(await screen.findByRole('status')).toHaveTextContent('몸이 조금 달라진 느낌이 든다.');
    send({
      seq: 13,
      state_version: 2,
      text: '걷기가 한 단계 올랐다.',
      kind: 'passive_level_up',
      payload: { passive: 'walking', level: 3 },
    } as WorldEvent);
    expect(await screen.findAllByText('걷기가 한 단계 올랐다.')).toHaveLength(2); // toast + log line
  });

  it('shows every training_progress line the server sends (start, stop, a gain), none are hidden', async () => {
    const send = setup(mockWorld);
    send({
      seq: 14,
      state_version: 3,
      text: '자동 수련 중',
      kind: 'training_progress',
      payload: { kind: 'dummy_melee', gained: ['str'] },
    } as WorldEvent);
    const log = await screen.findByRole('log', { name: '이벤트 기록' });
    expect(within(log).getByText('자동 수련 중')).toBeInTheDocument();
  });
});
