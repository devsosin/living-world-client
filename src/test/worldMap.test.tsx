import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { Position } from '@/domain/character';
import type { WorldSnapshot } from '@/domain/snapshot';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { TIME_SCALE } from '@/infrastructure/mocks/seed';
import { server } from '@/infrastructure/mocks/server';
import { createWrapper } from '@/test/queryWrapper';
import { WorldMap } from '@/ui/features/map/WorldMap';

function renderMap() {
  const { Wrapper } = createWrapper();
  return render(<WorldMap />, { wrapper: Wrapper });
}

/** Serve the mock snapshot with a chosen position/movement. */
function serveAt(position: Position, movement: WorldSnapshot['movement'] = null) {
  server.use(
    http.get('/api/worlds/:worldId/snapshot', () => {
      const s = mockWorld.snapshot();
      return HttpResponse.json({ ...s, character: { ...s.character, position }, movement });
    }),
  );
}

/** One-leg path gate (30,70) → north forest (30,60): 10 km, 2.5 game hours on the road. */
const GATE_PATH = {
  mode: 'walk' as const,
  points: [
    { x: 30, y: 70 },
    { x: 30, y: 60 },
  ],
  segments: [{ distance_km: 10, seconds: 9000 }],
  total_seconds: 9000,
  total_distance_km: 10,
};

const marker = () => screen.findByTestId('player-marker');
const translate = (el: HTMLElement) => el.getAttribute('transform');

describe('WorldMap', () => {
  it('draws every node with an accessible label and marks the current position', async () => {
    renderMap();
    const gate = await screen.findByRole('button', {
      name: /아르덴 성문, 왕국 거점, 위험도 1, 현재 위치/,
    });
    expect(gate).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /회색 협곡, 분쟁 지역, 위험도 4/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /북쪽 숲, 탐험 지역/ })).toBeInTheDocument();
    expect(translate(await marker())).toBe('translate(30 70)');
    fireEvent.click(screen.getByRole('button', { name: '범례' }));
    expect(screen.getByRole('list', { name: '범례' })).toHaveTextContent('분쟁 지역');
  });

  it('places the marker along the route by elapsed game time', async () => {
    const departed = mockWorld.snapshot().clock.game_time_seconds - 4500;
    const m = { route: 'gate_north_forest', from: 'gate', to: 'north_forest' };
    serveAt(
      { type: 'on_route', ...m, departed_at: departed },
      { ...m, path: GATE_PATH, started_at_seconds: departed, arrives_at_seconds: departed + 9000 },
    );
    renderMap();
    const el = await marker();
    expect(el).toHaveAttribute('data-moving', 'true');
    expect(el).toHaveAccessibleName(/이동 중 아르덴 성문 → 북쪽 숲 5\d%/);
    const [x, y] = /translate\(([\d.]+) ([\d.]+)\)/
      .exec(translate(el) ?? '')!
      .slice(1)
      .map(Number);
    expect(x).toBe(30);
    expect(y).toBeGreaterThan(64);
    expect(y).toBeLessThan(66.5);
  });

  it('offers walk/run once: under the map while standing, only on the map while moving', async () => {
    const standing = renderMap();
    expect(await screen.findByRole('group', { name: '이동 수단' })).toBeInTheDocument();
    standing.unmount();

    const departed = mockWorld.snapshot().clock.game_time_seconds - 4500;
    const m = { route: 'gate_north_forest', from: 'gate', to: 'north_forest' };
    serveAt(
      { type: 'on_route', ...m, departed_at: departed },
      { ...m, path: GATE_PATH, started_at_seconds: departed, arrives_at_seconds: departed + 9000 },
    );
    renderMap();
    await marker();
    expect(screen.queryByRole('group', { name: '이동 수단' })).not.toBeInTheDocument();
  });

  it('shows a stopped_on_route position still, at traveled_seconds', async () => {
    serveAt({
      type: 'stopped_on_route',
      route: 'gate_north_forest',
      from: 'gate',
      to: 'north_forest',
      traveled_seconds: 450, // 5% of the 9000 s road
    });
    renderMap();
    const el = await marker();
    expect(el).toHaveAttribute('data-moving', 'false');
    expect(el).toHaveAccessibleName(/경로 위에서 멈춤 .* 5%/);
    expect(translate(el)).toBe('translate(30 69.5)');
  });

  it('keeps the marker at the destination until the server confirms arrival, then settles', async () => {
    const now = mockWorld.snapshot().clock.game_time_seconds;
    const m = { route: 'gate_north_forest', from: 'gate', to: 'north_forest' };
    let calls = 0;
    server.use(
      http.get('/api/worlds/:worldId/snapshot', () => {
        calls += 1;
        const s = mockWorld.snapshot();
        const position: Position =
          calls === 1
            ? { type: 'on_route', ...m, departed_at: now - 10000 }
            : { type: 'at_node', location: 'north_forest' };
        const movement =
          calls === 1
            ? {
                ...m,
                path: GATE_PATH,
                started_at_seconds: now - 10000,
                arrives_at_seconds: now - 1000,
              }
            : null;
        return HttpResponse.json({ ...s, character: { ...s.character, position }, movement });
      }),
    );
    renderMap();
    await waitFor(() => expect(calls).toBeGreaterThanOrEqual(2));
    await waitFor(() =>
      expect(screen.getByTestId('player-marker')).toHaveAccessibleName('현재 위치: 북쪽 숲'),
    );
    expect(translate(screen.getByTestId('player-marker'))).toBe('translate(30 60)');
  });

  it('selecting a node shows route time and danger and sends no action', async () => {
    const posted = vi.fn();
    server.use(http.post('/api/worlds/:worldId/actions', () => (posted(), HttpResponse.json({}))));
    const startedAt = Date.now();
    const before = mockWorld.snapshot();
    renderMap();
    fireEvent.click(await screen.findByRole('button', { name: /^북쪽 숲, 탐험 지역/ }));
    expect(
      screen.getByText(/북쪽 숲 → 회색 협곡 · 게임 1시간 21분 · 위험도 4/),
    ).toBeInTheDocument();
    expect(screen.getByText(/북쪽 숲 → 아르덴 성문 · 게임 2시간 30분/)).toBeInTheDocument();
    expect(posted).not.toHaveBeenCalled();
    const after = mockWorld.snapshot();
    // The mock clock follows the wall clock (x TIME_SCALE), so allow what really elapsed: a loaded host is slow, not wrong.
    const elapsedS = (Date.now() - startedAt) / 1000;
    expect(after.clock.game_time_seconds - before.clock.game_time_seconds).toBeLessThanOrEqual(
      Math.ceil(elapsedS * TIME_SCALE) + 1,
    );
    expect(after.character).toEqual(before.character);
    expect(after.state_version).toBe(before.state_version);
  });
});
