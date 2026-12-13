import type { Position } from './character';
import { characterStatus, positionLabel } from './characterView';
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
