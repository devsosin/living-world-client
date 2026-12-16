import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import pauseStarted from '@/infrastructure/mocks/pause/fixtures/event_move_started_resumed.json';
import type { WorldEvent } from '@/domain/events';
import { server } from '@/infrastructure/mocks/server';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { WorldMap } from '@/ui/features/map/WorldMap';
import { ArmyPanel } from '@/ui/features/character/ArmyPanel';
import { CharacterPanel } from '@/ui/features/character/CharacterPanel';
import { PlayLog } from '@/ui/features/play-log/PlayLog';
import { EVENT_LOG_KEY } from '@/ui/hooks/useEventLog';
import { SNAPSHOT_KEY } from '@/ui/hooks/useSnapshot';

function setup(ui: React.ReactNode) {
  const { Wrapper, queryClient } = createWrapper();
  render(ui, { wrapper: Wrapper });
  return { queryClient };
}

const refetch = (qc: ReturnType<typeof setup>['queryClient']) =>
  act(() => qc.invalidateQueries({ queryKey: SNAPSHOT_KEY }));

describe('rest display (CLT-35)', () => {
  beforeEach(() => mockWorld.reset());

  it('shows "휴식 중 (거점) · 가득 참까지 N분" and the server HP/MP while resting; nothing when not', async () => {
    const { queryClient } = setup(<CharacterPanel />);
    await screen.findByRole('meter', { name: 'HP' });
    expect(screen.queryByText(/휴식 중/)).toBeNull();

    mockWorld.submit({
      action_id: 'rest',
      expected_state_version: mockWorld.snapshot().state_version,
      idempotency_key: 'rest-ui',
    });
    await refetch(queryClient);
    expect(await screen.findByRole('status')).toHaveTextContent(
      /휴식 중 \(거점\) · 가득 참까지 \d+분/,
    );
    expect(screen.getByText(/휴식 중$/)).toBeInTheDocument(); // header status
  });

  it('the HP bar follows the line to full_at_seconds between snapshots', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    try {
      const snap = mockWorld.snapshot();
      const t0 = snap.clock.game_time_seconds;
      const resting = {
        ...snap,
        character: { ...snap.character, hp: 40, stats: { ...snap.character.stats, max_hp: 100 } },
        rest: { place: 'field', started_at_seconds: t0, full_at_seconds: t0 + 1200 },
      };
      server.use(http.get('/api/worlds/dev/snapshot', () => HttpResponse.json(resting)));
      setup(<CharacterPanel />);
      const hp = await screen.findByRole('meter', { name: 'HP' });
      expect(hp).toHaveAttribute('aria-valuenow', '40');
      expect(screen.getByRole('status')).toHaveTextContent('휴식 중 (야외)');
      // 6 game seconds per real second: 25 real seconds = 150 of the 1200 game seconds to full
      // (under the 30 s snapshot refresh, which would restart the line from the new snapshot).
      await act(() => vi.advanceTimersByTimeAsync(25_000));
      expect(Number(hp.getAttribute('aria-valuenow'))).toBe(47);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('army unit HP while resting', () => {
  beforeEach(() => mockWorld.reset());

  it('shows 휴식 중 and interpolates unit HP toward full_at_seconds; idle shows the snapshot value', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    try {
      const snap = mockWorld.snapshot();
      const t0 = snap.clock.game_time_seconds;
      const unit = {
        id: 'u1',
        name: '푸른 슬라임',
        kind: { type: 'captured_monster' },
        stats: { ...snap.character.stats, max_hp: 100 },
        hp: 40,
        status: 'injured',
      };
      const resting = {
        ...snap,
        army: { units: [unit] },
        rest: { place: 'field', started_at_seconds: t0, full_at_seconds: t0 + 1200 },
      };
      server.use(http.get('/api/worlds/dev/snapshot', () => HttpResponse.json(resting)));
      setup(<ArmyPanel />);
      const hp = await screen.findByRole('meter', { name: '푸른 슬라임 HP' });
      expect(hp).toHaveAttribute('aria-valuenow', '40');
      expect(screen.getByText('휴식 중')).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(25_000));
      expect(Number(hp.getAttribute('aria-valuenow'))).toBe(47);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('paused move card (CLT-35)', () => {
  beforeEach(() => {
    mockWorld.reset();
    mockWorld.submit({
      action_id: 'move_to_location',
      target_id: 'north_forest',
      expected_state_version: mockWorld.snapshot().state_version,
      idempotency_key: 'go',
    });
    mockWorld.pauseMove('low_hp');
  });

  it('shows the reason and both choices; "계속 이동" sends resume_move and the card goes after confirmation', async () => {
    const submit = vi.spyOn(mockWorld, 'submit');
    setup(<PlayLog />);
    const card = await screen.findByRole('region', { name: '멈춘 이동' });
    expect(card).toHaveTextContent('이겼지만 체력이 너무 낮다.');
    expect(card).toHaveTextContent('북쪽 숲');
    expect(within(card).getByRole('button', { name: '휴식' })).toBeEnabled();
    await userEvent.click(within(card).getByRole('button', { name: '계속 이동' }));
    expect(submit).toHaveBeenCalledWith(expect.objectContaining({ action_id: 'resume_move' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: '멈춘 이동' })).toBeNull());
    expect(mockWorld.snapshot().movement).not.toBeNull();
  });

  it('"휴식" sends rest', async () => {
    setup(<PlayLog />);
    const card = await screen.findByRole('region', { name: '멈춘 이동' });
    await userEvent.click(within(card).getByRole('button', { name: '휴식' }));
    await waitFor(() => expect(mockWorld.snapshot().rest).toBeDefined());
    await waitFor(() => expect(screen.queryByRole('region', { name: '멈춘 이동' })).toBeNull());
  });

  it('a button shows only while the server offers its action', async () => {
    const snap = mockWorld.snapshot();
    server.use(
      http.get('/api/worlds/dev/snapshot', () =>
        HttpResponse.json({ ...snap, available_actions: ['rest'] }),
      ),
    );
    setup(<PlayLog />);
    const card = await screen.findByRole('region', { name: '멈춘 이동' });
    expect(within(card).queryByRole('button', { name: '계속 이동' })).toBeNull();
    expect(within(card).getByRole('button', { name: '휴식' })).toBeInTheDocument();
  });
});

describe('continue after battle toggle and resumed log (CLT-35)', () => {
  beforeAll(() => {
    const identity = { inverse: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) };
    Object.defineProperty(SVGElement.prototype, 'getScreenCTM', { value: () => identity });
  });
  beforeEach(() => {
    mockWorld.reset();
    uiStore.setState({ railOpen: true, continueAfterBattle: true });
  });

  const pickNorthForest = async () => {
    fireEvent.click(await screen.findByRole('button', { name: /북쪽 숲, 탐험 지역/ }));
    const confirm = await screen.findByRole('button', { name: '여기로 이동' });
    await waitFor(() => expect(confirm).toBeEnabled());
    return confirm;
  };

  it('is on by default and not sent; switched off it sends continue_after_battle: false with the location move', async () => {
    const submit = vi.spyOn(mockWorld, 'submit');
    setup(<WorldMap />);
    const confirm = await pickNorthForest();
    const toggle = screen.getByRole('checkbox', { name: '전투 후 계속 이동' });
    expect(toggle).toBeChecked();
    await userEvent.click(toggle);
    expect(toggle).not.toBeChecked();
    fireEvent.click(confirm);
    await waitFor(() => expect(submit).toHaveBeenCalled());
    expect(submit.mock.calls[0]![0]).toMatchObject({
      action_id: 'move_to_location',
      continue_after_battle: false,
    });
  });

  it('left on, the field is omitted (the server default is on)', async () => {
    const submit = vi.spyOn(mockWorld, 'submit');
    setup(<WorldMap />);
    fireEvent.click(await pickNorthForest());
    await waitFor(() => expect(submit).toHaveBeenCalled());
    expect(submit.mock.calls[0]![0]).not.toHaveProperty('continue_after_battle');
  });

  it('a resumed move_started is tagged "이동을 이어 간다" with the server text', async () => {
    const { queryClient } = setup(<PlayLog />);
    queryClient.setQueryData(EVENT_LOG_KEY, [pauseStarted as unknown as WorldEvent]);
    expect(await screen.findByText('이동을 이어 간다')).toBeInTheDocument();
    expect(screen.getByText(pauseStarted.text)).toBeInTheDocument();
  });
});
