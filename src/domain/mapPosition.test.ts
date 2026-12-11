import type { GameMap } from './map';
import { estimateGameSeconds } from './gameTime';
import { placePlayer } from './mapPosition';

const map: GameMap = {
  regions: [],
  locations: [
    {
      id: 'a',
      name: 'A',
      region: 'r',
      kind: 'settlement',
      danger: 1,
      encounter_table: null,
      point: { x: 0, y: 0 },
    },
    {
      id: 'b',
      name: 'B',
      region: 'r',
      kind: 'wilderness',
      danger: 1,
      encounter_table: null,
      point: { x: 100, y: 40 },
    },
  ],
  routes: [
    { id: 'ab', a: 'a', b: 'b', distance_km: 3, duration_minutes: 30, danger: 1, blocked: false },
  ],
};
const route = { route: 'ab', from: 'a', to: 'b' };

describe('placePlayer', () => {
  it('puts the player on the node', () => {
    expect(placePlayer(map, { type: 'at_node', location: 'b' }, 0)).toMatchObject({
      kind: 'node',
      point: { x: 100, y: 40 },
    });
  });

  it('interpolates on_route by elapsed game seconds', () => {
    const p = placePlayer(map, { type: 'on_route', ...route, departed_at: 1000 }, 1900);
    expect(p).toMatchObject({
      kind: 'route',
      fraction: 0.5,
      moving: true,
      point: { x: 50, y: 20 },
    });
  });

  it('clamps to the route ends', () => {
    const pos = { type: 'on_route', ...route, departed_at: 1000 } as const;
    expect(placePlayer(map, pos, 500)).toMatchObject({ fraction: 0, point: { x: 0, y: 0 } });
    expect(placePlayer(map, pos, 9999)).toMatchObject({ fraction: 1, point: { x: 100, y: 40 } });
  });

  it('keeps a stopped_on_route marker still regardless of the clock', () => {
    const pos = { type: 'stopped_on_route', ...route, traveled_seconds: 450 } as const;
    const early = placePlayer(map, pos, 0);
    const late = placePlayer(map, pos, 99999);
    expect(early).toMatchObject({ fraction: 0.25, moving: false, point: { x: 25, y: 10 } });
    expect(late).toEqual(early);
    expect(placePlayer(map, { ...pos, traveled_seconds: 99999 }, 0)).toMatchObject({ fraction: 1 });
  });

  it('returns null for unknown ids', () => {
    expect(placePlayer(map, { type: 'at_node', location: 'zz' }, 0)).toBeNull();
  });
});

describe('estimateGameSeconds', () => {
  const clock = { game_time_seconds: 1000, time_scale: 6, server_time_ms: 5 };
  it('advances game time by scale from the receive time', () => {
    expect(estimateGameSeconds(clock, 10_000, 20_000)).toBe(1060);
    expect(estimateGameSeconds(clock, 10_000, 5_000)).toBe(1000);
  });
});
