import { moveOptions } from './actionView';
import type { Position } from './character';
import type { GameMap } from './map';

const loc = (id: string, name: string, x: number) => ({
  id,
  name,
  region: 'r',
  kind: 'settlement' as const,
  danger: 1,
  encounter_table: null,
  point: { x, y: 0 },
});
// 2 km at 4 km/h = 1800 game seconds.
const map: GameMap = {
  regions: [],
  locations: [loc('a', 'A', 0), loc('b', 'B', 2)],
  routes: [{ id: 'ab', a: 'a', b: 'b', danger: 1, blocked: false }],
};
const options = (position: Position, m: GameMap = map) =>
  moveOptions({ map: m, character: { position } as never });

describe('moveOptions', () => {
  it('lists the neighbours of a node', () => {
    expect(options({ type: 'at_node', location: 'a' })).toEqual([
      { id: 'b', name: 'B', minutes: 30 },
    ]);
  });

  it('after a stop on a route offers both ends with the remaining time (to first, then from)', () => {
    const stopped: Position = {
      type: 'stopped_on_route',
      route: 'ab',
      from: 'a',
      to: 'b',
      traveled_seconds: 601,
    };
    expect(options(stopped)).toEqual([
      { id: 'b', name: 'B', minutes: 20 }, // 1199 s left, rounded up like the server
      { id: 'a', name: 'A', minutes: 11 }, // 601 s back
    ]);
  });

  it('offers nothing on a blocked route or on a bare point (the server offers move_to_point only)', () => {
    const blocked = { ...map, routes: [{ ...map.routes[0]!, blocked: true }] };
    const stopped: Position = {
      type: 'stopped_on_route',
      route: 'ab',
      from: 'a',
      to: 'b',
      traveled_seconds: 600,
    };
    expect(options(stopped, blocked)).toEqual([]);
    expect(options({ type: 'at_point', point: { x: 1, y: 1 } })).toEqual([]);
  });
});
