import type { Movement } from './movement';
import type { PathView } from './path';
import { bearingBetween, headingAtFraction, remainingText, travelLine } from './travelView';

const path = (pts: [number, number][], km: number[]): PathView => ({
  mode: 'walk',
  points: pts.map(([x, y]) => ({ x, y })),
  segments: km.map((d) => ({ distance_km: d, seconds: d * 900 })),
  total_seconds: km.reduce((a, b) => a + b, 0) * 900,
  total_distance_km: km.reduce((a, b) => a + b, 0),
});

describe('bearingBetween', () => {
  it('north is up the map (y shrinks), east is +x', () => {
    expect(bearingBetween({ x: 5, y: 5 }, { x: 5, y: 1 })).toBe(0);
    expect(bearingBetween({ x: 5, y: 5 }, { x: 9, y: 5 })).toBe(90);
    expect(bearingBetween({ x: 5, y: 5 }, { x: 5, y: 9 })).toBe(180);
    expect(bearingBetween({ x: 5, y: 5 }, { x: 1, y: 5 })).toBe(270);
    expect(bearingBetween({ x: 5, y: 5 }, { x: 5, y: 5 })).toBeNull();
  });
});

describe('headingAtFraction', () => {
  const p = path(
    [
      [0, 10],
      [10, 10],
      [10, 0],
    ],
    [10, 10],
  ); // east, then north
  it('follows the leg the character is on', () => {
    expect(headingAtFraction(p, 0.2)).toBe(90);
    expect(headingAtFraction(p, 0.5)).toBe(90);
    expect(headingAtFraction(p, 0.8)).toBe(0);
    expect(headingAtFraction(p, 1)).toBe(0);
  });
  it('null for a path with no leg', () => {
    expect(headingAtFraction(path([[1, 1]], []), 0.5)).toBeNull();
  });
});

describe('travel line', () => {
  it('rounds the time up and names the ends', () => {
    expect(remainingText(10)).toBe('약 1분');
    expect(remainingText(61 * 60)).toBe('약 1시간 1분');
    expect(remainingText(2 * 3600)).toBe('약 2시간');
    const m = {
      path: path(
        [
          [0, 0],
          [0, 4],
        ],
        [4],
      ),
      arrives_at_seconds: 1000,
    } as Movement;
    const line = travelLine(
      { terrain: undefined, regions: [], locations: [], routes: [] },
      m,
      0.5,
      100,
    );
    expect(line.title).toBe('목적지로 이동 중');
    expect(line.detail).toBe('남은 2.0 km · 약 15분');
  });
});
