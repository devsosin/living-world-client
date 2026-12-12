import { isOnMap, toTarget } from './mapPoint';

describe('toTarget', () => {
  it('rounds to 0.1 and clamps to the map', () => {
    expect(toTarget(62.46, 41.04)).toEqual({ x: 62.5, y: 41 });
    expect(toTarget(-3, 140)).toEqual({ x: 0, y: 100 });
  });
});

describe('isOnMap', () => {
  it('rejects the margin around the map and NaN', () => {
    expect(isOnMap(0, 100)).toBe(true);
    expect(isOnMap(-0.1, 50)).toBe(false);
    expect(isOnMap(50, 100.1)).toBe(false);
    expect(isOnMap(Number.NaN, 5)).toBe(false);
  });
});
