import { act, render, screen } from '@testing-library/react';
import { MockWorld } from '@/infrastructure/mocks/mockWorld';
import { createWrapper } from '@/test/queryWrapper';
import type { WorldEvent } from '@/domain/events';
import { SPECIAL_COLLAPSE_MS, SPECIAL_SHOW_MS } from '@/domain/specialEvents';
import { PlayLog } from '@/ui/features/play-log/PlayLog';
import { EVENT_LOG_KEY } from '@/ui/hooks/useEventLog';
import { SNAPSHOT_KEY } from '@/ui/hooks/useSnapshot';

const skill = (seq: number, text: string): WorldEvent =>
  ({ seq, text, kind: 'skill_discovered', payload: { skill: 'guard' } }) as WorldEvent;
const move = (seq: number): WorldEvent =>
  ({ seq, text: '길을 나선다.', kind: 'move_cancelled', payload: {} }) as WorldEvent;

function setup(history: WorldEvent[] = []) {
  const { Wrapper, queryClient } = createWrapper();
  const snapshot = { ...new MockWorld().snapshot(), seq: 10 };
  queryClient.setQueryData(SNAPSHOT_KEY, snapshot);
  queryClient.setQueryData(EVENT_LOG_KEY, history);
  render(<PlayLog />, { wrapper: Wrapper });
  const wait = (ms: number) => {
    // Small steps: each state change (show → collapse → done) registers the next timer on re-render.
    for (let t = 0; t < ms; t += 50) {
      act(() => {
        vi.advanceTimersByTime(Math.min(50, ms - t));
      });
    }
    act(() => {
      vi.advanceTimersByTime(0);
    });
  };
  const send = (...events: WorldEvent[]) => {
    act(() => {
      queryClient.setQueryData(EVENT_LOG_KEY, (log: WorldEvent[] = []) => [...log, ...events]);
    });
    wait(0);
  };
  return { send, wait };
}

const card = () => screen.queryByRole('status');
const lines = () => screen.getByRole('log').textContent ?? '';

describe('special event card', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows the card first, then folds it into an accented log line that stays', () => {
    const { send, wait } = setup();
    send(skill(11, '방어의 감을 얻었다.'));
    expect(card()).toHaveTextContent('방어의 감을 얻었다.');
    expect(card()).toHaveAttribute('data-phase', 'show');
    expect(lines()).not.toContain('방어의 감');

    wait(SPECIAL_SHOW_MS - 1);
    expect(card()).toHaveAttribute('data-phase', 'show');
    wait(1);
    expect(card()).toHaveAttribute('data-phase', 'collapse');
    wait(SPECIAL_COLLAPSE_MS);
    expect(card()).toBeNull();
    expect(lines()).toContain('방어의 감을 얻었다.');
    expect(document.querySelector('.special-line')).not.toBeNull();
  });

  it('a tap folds the card early', () => {
    const { send, wait } = setup();
    send(skill(11, '첫 번째'));
    act(() => screen.getByRole('button', { name: /첫 번째/ }).click());
    wait(0);
    expect(card()).toHaveAttribute('data-phase', 'collapse');
    wait(SPECIAL_COLLAPSE_MS);
    expect(card()).toBeNull();
    expect(lines()).toContain('첫 번째');
  });

  it('queues several special events instead of overlapping them', () => {
    const { send, wait } = setup();
    send(skill(11, '첫 번째'), skill(12, '두 번째'));
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(card()).toHaveTextContent('첫 번째');
    wait(SPECIAL_SHOW_MS + SPECIAL_COLLAPSE_MS);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(card()).toHaveTextContent('두 번째');
    expect(lines()).toContain('첫 번째');
    expect(lines()).not.toContain('두 번째');
    wait(SPECIAL_SHOW_MS + SPECIAL_COLLAPSE_MS);
    expect(card()).toBeNull();
    expect(lines()).toContain('두 번째');
  });

  it('leaves ordinary events as they are: no card, plain line', () => {
    const { send } = setup();
    send(move(11));
    expect(card()).toBeNull();
    expect(lines()).toContain('길을 나선다.');
    expect(document.querySelector('.special-line')).toBeNull();
  });

  it('events from before the first snapshot are history: accented line, no card', () => {
    setup([skill(5, '예전에 얻은 감')]);
    expect(card()).toBeNull();
    expect(lines()).toContain('예전에 얻은 감');
    expect(document.querySelector('.special-line')).not.toBeNull();
  });

  it('skips the fold animation under prefers-reduced-motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { send, wait } = setup();
    send(skill(11, '움직임 없이'));
    wait(SPECIAL_SHOW_MS);
    expect(card()).toBeNull();
    expect(lines()).toContain('움직임 없이');
    vi.unstubAllGlobals();
  });
});
