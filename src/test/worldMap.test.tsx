import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { Position } from '@/domain/character';
import type { WorldSnapshot } from '@/domain/snapshot';
import { mockWorld } from '@/infrastructure/mocks/handlers';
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
    expect(screen.getByRole('list', { name: '범례' })).toHaveTextContent('분쟁 지역');
  });

  it('places the marker along the route by elapsed game time', async () => {
    const departed = mockWorld.snapshot().clock.game_time_seconds - 900;
    const m = { route: 'gate_north_forest', from: 'gate', to: 'north_forest' };
    serveAt(
      { type: 'on_route', ...m, departed_at: departed },
      { ...m, started_at_seconds: departed, arrives_at_seconds: departed + 1800 },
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
    expect(y).toBeGreaterThan(50);
    expect(y).toBeLessThan(54);
  });

  it('shows a stopped_on_route position still, at traveled_seconds', async () => {
    serveAt({
      type: 'stopped_on_route',
      route: 'gate_north_forest',
      from: 'gate',
      to: 'north_forest',
      traveled_seconds: 450,
    });
    renderMap();
    const el = await marker();
    expect(el).toHaveAttribute('data-moving', 'false');
    expect(el).toHaveAccessibleName(/경로 위에서 멈춤 .* 25%/);
    expect(translate(el)).toBe('translate(30 61.25)');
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
            ? { type: 'on_route', ...m, departed_at: now - 5000 }
            : { type: 'at_node', location: 'north_forest' };
        const movement =
          calls === 1
            ? { ...m, started_at_seconds: now - 5000, arrives_at_seconds: now - 3200 }
            : null;
        return HttpResponse.json({ ...s, character: { ...s.character, position }, movement });
      }),
    );
    renderMap();
    await waitFor(() => expect(calls).toBeGreaterThanOrEqual(2));
    await waitFor(() =>
      expect(screen.getByTestId('player-marker')).toHaveAccessibleName('현재 위치: 북쪽 숲'),
    );
    expect(translate(screen.getByTestId('player-marker'))).toBe('translate(30 35)');
  });

  it('selecting a node shows route time and danger and sends no action', async () => {
    const posted = vi.fn();
    server.use(http.post('/api/worlds/:worldId/actions', () => (posted(), HttpResponse.json({}))));
    const before = mockWorld.snapshot();
    renderMap();
    fireEvent.click(await screen.findByRole('button', { name: /북쪽 숲/ }));
    expect(
      screen.getByText(/북쪽 숲 → 회색 협곡 · 게임 1시간 30분 · 위험도 4/),
    ).toBeInTheDocument();
    expect(screen.getByText(/북쪽 숲 → 아르덴 성문 · 게임 30분/)).toBeInTheDocument();
    expect(posted).not.toHaveBeenCalled();
    const after = mockWorld.snapshot();
    expect(after.clock.game_time_seconds - before.clock.game_time_seconds).toBeLessThan(5);
    expect(after.character).toEqual(before.character);
    expect(after.state_version).toBe(before.state_version);
  });
});
