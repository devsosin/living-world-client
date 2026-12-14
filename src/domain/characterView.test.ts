import type { Position } from './character';
import { bearingName, characterStatus, pointLabel, positionLabel } from './characterView';
import type { GameMap } from './map';

const loc = (id: string, name: string) => ({
  id,
  name,
  region: 'r',
  kind: 'settlement' as const,
  danger: 1,
  encounter_table: null,
  point: { x: 0, y: 0 },
});
const map: GameMap = {
  regions: [],
  locations: [loc('gate', '아르덴 성문'), loc('forest', '북쪽 숲'), loc('camp', '붉은엄니 야영지')],
  routes: [],
};
const stopped = (from: string, to: string): Position => ({
  type: 'stopped_on_route',
  route: 'r',
  from,
  to,
  traveled_seconds: 10,
});

describe('positionLabel', () => {
  it('says "between" for a stop on a route, never "moving" (CLT-16)', () => {
    expect(positionLabel(stopped('gate', 'forest'), map)).toBe('아르덴 성문과 북쪽 숲 사이');
    expect(positionLabel(stopped('forest', 'gate'), map)).toBe('북쪽 숲과 아르덴 성문 사이');
    expect(positionLabel(stopped('camp', 'gate'), map)).toBe('붉은엄니 야영지와 아르덴 성문 사이');
  });

  it('keeps the moving text only for a move in progress', () => {
    const moving: Position = {
      type: 'on_route',
      route: 'r',
      from: 'gate',
      to: 'forest',
      departed_at: 0,
    };
    expect(positionLabel(moving, map)).toBe('아르덴 성문 → 북쪽 숲 (이동 중)');
  });
});

describe('characterStatus', () => {
  it('is 대기 after an encounter stopped the move (movement cleared, no encounter)', () => {
    expect(characterStatus({ movement: null, encounter: null })).toBe('대기');
  });
});

describe('pointLabel', () => {
  const at = (id: string, name: string, x: number, y: number) => ({
    ...loc(id, name),
    point: { x, y },
  });
  const m: GameMap = {
    ...map,
    locations: [at('gate', '아르덴 성문', 30, 30), at('forest', '북쪽 숲', 30, 5)],
  };

  it('names the nearest location, 8-way bearing and rounded km', () => {
    expect(pointLabel({ x: 32, y: 28 }, m)).toBe('아르덴 성문 북동쪽 3km');
    expect(pointLabel({ x: 30, y: 36 }, m)).toBe('아르덴 성문 남쪽 6km');
    expect(pointLabel({ x: 24, y: 30 }, m)).toBe('아르덴 성문 서쪽 6km');
  });

  it('says 근처 under 1 km, including exactly on the location', () => {
    expect(pointLabel({ x: 30, y: 30 }, m)).toBe('아르덴 성문 근처');
    expect(pointLabel({ x: 30.5, y: 30.5 }, m)).toBe('아르덴 성문 근처');
    expect(pointLabel({ x: 31, y: 30 }, m)).toBe('아르덴 성문 동쪽 1km');
  });

  it('picks the nearest of several locations', () => {
    expect(pointLabel({ x: 30, y: 10 }, m)).toBe('북쪽 숲 남쪽 5km');
  });

  it('falls back to coordinates on a map without locations', () => {
    expect(pointLabel({ x: 31.4, y: 64.6 }, { ...map, locations: [] })).toBe('지도 위 (31, 65)');
  });

  it('is used for a stopped-on-map position', () => {
    const p: Position = { type: 'at_point', point: { x: 32, y: 28 } };
    expect(positionLabel(p, m)).toBe('아르덴 성문 북동쪽 3km');
  });
});

describe('bearingName', () => {
  it('covers all eight directions with north toward smaller y', () => {
    const o = { x: 50, y: 50 };
    const at = (dx: number, dy: number) => bearingName(o, { x: 50 + dx, y: 50 + dy });
    expect([
      at(0, -9),
      at(9, -9),
      at(9, 0),
      at(9, 9),
      at(0, 9),
      at(-9, 9),
      at(-9, 0),
      at(-9, -9),
    ]).toEqual(['북', '북동', '동', '남동', '남', '남서', '서', '북서']);
    expect(at(0, 0)).toBe('북');
  });
});
