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
      point: { x: 2, y: 0 },
    },
  ],
  routes: [{ id: 'ab', a: 'a', b: 'b', danger: 1, blocked: false }],
};
const route = { route: 'ab', from: 'a', to: 'b' };

describe('placePlayer', () => {
  it('puts the player on the node', () => {
    expect(placePlayer(map, { type: 'at_node', location: 'b' }, 0)).toMatchObject({
      kind: 'node',
      point: { x: 2, y: 0 },
    });
  });

  it('interpolates on_route by elapsed game seconds', () => {
    const p = placePlayer(map, { type: 'on_route', ...route, departed_at: 1000 }, 1900);
    expect(p).toMatchObject({
      kind: 'route',
      fraction: 0.5,
      moving: true,
      point: { x: 1, y: 0 },
    });
  });

  it('clamps to the route ends', () => {
    const pos = { type: 'on_route', ...route, departed_at: 1000 } as const;
    expect(placePlayer(map, pos, 500)).toMatchObject({ fraction: 0, point: { x: 0, y: 0 } });
    expect(placePlayer(map, pos, 9999)).toMatchObject({ fraction: 1, point: { x: 2, y: 0 } });
  });

  it('keeps a stopped_on_route marker still regardless of the clock', () => {
    const pos = { type: 'stopped_on_route', ...route, traveled_seconds: 450 } as const;
    const early = placePlayer(map, pos, 0);
    const late = placePlayer(map, pos, 99999);
    expect(early).toMatchObject({ fraction: 0.25, moving: false, point: { x: 0.5, y: 0 } });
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

describe('placePlayer with a server path', () => {
  const path = {
    mode: 'walk' as const,
    points: [
      { x: 10, y: 10 },
      { x: 20, y: 10 },
    ],
    segments: [{ distance_km: 10, seconds: 1000 }],
    total_seconds: 1000,
    total_distance_km: 10,
  };
  const movement = { path, started_at_seconds: 500, arrives_at_seconds: 1500 };

  it('follows movement.path by elapsed time for an on_path point move', () => {
    const pos = { type: 'on_path', departed_at: 500, to: { x: 20, y: 10 } } as const;
    expect(placePlayer(map, pos, 1000, movement)).toMatchObject({
      kind: 'path',
      fraction: 0.5,
      point: { x: 15, y: 10 },
    });
  });

  it('draws nothing for on_path without a movement (nothing confirmed to draw)', () => {
    const pos = { type: 'on_path', departed_at: 500, to: { x: 20, y: 10 } } as const;
    expect(placePlayer(map, pos, 1000)).toBeNull();
  });

  it('places an at_point character on its point', () => {
    expect(placePlayer(map, { type: 'at_point', point: { x: 7, y: 8 } }, 0)).toEqual({
      kind: 'point',
      point: { x: 7, y: 8 },
    });
  });
});
