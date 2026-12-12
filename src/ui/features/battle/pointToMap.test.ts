import { pointToMap } from './pointToMap';

const map = { width: 24, height: 16 };

describe('pointToMap', () => {
  it('maps a point in an exactly fitting box (1 px per unit, pad 1)', () => {
    const rect = { left: 10, top: 20, width: 26, height: 18 };
    expect(pointToMap(rect, map, 1, 10 + 1 + 5, 20 + 1 + 8)).toEqual([5, 8]);
  });

  it('accounts for letterboxing on a wide box', () => {
    const rect = { left: 0, top: 0, width: 126, height: 18 }; // 50 px of bars each side
    expect(pointToMap(rect, map, 1, 50 + 1 + 12, 1 + 4)).toEqual([12, 4]);
  });

  it('clamps outside points to the map and ignores an empty box', () => {
    const rect = { left: 0, top: 0, width: 26, height: 18 };
    expect(pointToMap(rect, map, 1, -50, 500)).toEqual([0, 16]);
    expect(pointToMap({ ...rect, width: 0 }, map, 1, 1, 1)).toBeNull();
  });
});
