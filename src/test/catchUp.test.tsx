import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createWrapper } from '@/test/queryWrapper';
import { uiStore } from '@/state/uiStore';
import { catchUpLines, formatAway } from '@/domain/eventLog';
import type { WorldEvent } from '@/domain/events';
import { decodeEvent, decodeServerMessage } from '@/infrastructure/realtime/decode';
import { PlayLog } from '@/ui/features/play-log/PlayLog';
import { EVENT_LOG_KEY } from '@/ui/hooks/useEventLog';

// Shapes of server crates/protocol/fixtures/catch_up/*.json (SRV-59).
const restart = {
  seq: 212,
  state_version: 1402,
  text: '자리를 비운 동안 게임 시간으로 5시간 30분이 흘렀다. 중요한 일 3건.',
  kind: 'catch_up_completed',
  payload: {
    reason: 'restart',
    away_game_seconds: 19800,
    from_seq: 201,
    highlights: [
      { kind: 'arrived', text: '북쪽 숲에 도착했다.', importance: 50, seq: 204 },
      { kind: 'level_up', text: '레벨이 2에서 3으로 올랐다.', importance: 90 },
      { kind: 'brand_new_kind', text: '낯선 일이 있었다.', importance: 60 },
    ],
  },
};
const capped = {
  ...restart,
  seq: 340,
  payload: {
    ...restart.payload,
    reason: 'reconnect',
    away_game_seconds: 7200,
    omitted: 2,
    highlights: [{ kind: 'arrived', text: '성문에 도착했다.', importance: 50, seq: 319 }],
  },
};

const decoded = (raw: unknown) => decodeEvent(raw) as WorldEvent;

describe('catch_up_completed decode', () => {
  it('accepts the envelope without relying on state_version and keeps unknown highlight kinds', () => {
    const noVersion: Record<string, unknown> = { ...restart };
    delete noVersion.state_version;
    const e = decodeEvent(noVersion);
    expect(e?.kind).toBe('catch_up_completed');
    const msg = decodeServerMessage(JSON.stringify(restart));
    expect(msg.type).toBe('event');
  });

  it('rejects a payload without away_game_seconds and drops malformed highlights', () => {
    expect(decodeEvent({ ...restart, payload: { highlights: [] } })).toBeNull();
    const e = decodeEvent({
      ...restart,
      payload: { ...restart.payload, highlights: [{ nope: 1 }, ...restart.payload.highlights] },
    });
    expect(e?.kind === 'catch_up_completed' && e.payload.highlights).toHaveLength(3);
  });
});

describe('catch-up helpers', () => {
  it('formats game time and sorts highlights by importance', () => {
    expect(formatAway(19800)).toBe('5시간 30분');
    expect(formatAway(7200)).toBe('2시간');
    expect(formatAway(900)).toBe('15분');
    expect(formatAway(10)).toBe('1분 미만');
    const e = decoded(restart);
    if (e.kind !== 'catch_up_completed') throw new Error('kind');
    expect(catchUpLines(e.payload).map((h) => h.importance)).toEqual([90, 60, 50]);
  });
});

describe('catch-up card', () => {
  beforeEach(() => uiStore.setState({ dismissedCatchUp: 0 }));

  const setup = (events: unknown[]) => {
    const { Wrapper, queryClient } = createWrapper();
    queryClient.setQueryData(EVENT_LOG_KEY, events.map(decoded));
    render(<PlayLog />, { wrapper: Wrapper });
    return queryClient;
  };

  it('shows title and highlight lines, with "외 N건" only when omitted > 0', () => {
    setup([restart]);
    const card = screen.getByRole('region', { name: '자리를 비운 동안' });
    expect(within(card).getByText('자리를 비운 동안 (게임 시간 5시간 30분)')).toBeInTheDocument();
    expect(
      within(card)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['레벨이 2에서 3으로 올랐다.', '낯선 일이 있었다.', '북쪽 숲에 도착했다.']);
    expect(within(card).queryByText(/외 \d+건/)).toBeNull();
  });

  it('adds "외 N건" when omitted', () => {
    setup([capped]);
    expect(screen.getByText('외 2건')).toBeInTheDocument();
  });

  it('is pinned on top (not in the log list) and closes; the history keeps it, a newer one reopens', async () => {
    const qc = setup([restart]);
    expect(screen.queryByRole('log')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: '요약 닫기' }));
    expect(screen.queryByRole('region', { name: '자리를 비운 동안' })).toBeNull();
    // After closing, the summary stays in the history as a plain log line.
    expect(screen.getByText(restart.text)).toBeInTheDocument();
    act(() => qc.setQueryData(EVENT_LOG_KEY, [decoded(restart), decoded(capped)]));
    expect(await screen.findByRole('region', { name: '자리를 비운 동안' })).toBeInTheDocument();
  });
});
