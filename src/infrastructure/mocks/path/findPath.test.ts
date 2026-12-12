import { sampleAt } from '@/domain/path';
import { MOCK_MAP } from '../seed';
import { findPath } from './findPath';
import { TerrainGrid } from './terrainGrid';

const grid = new TerrainGrid(MOCK_MAP);

describe('mock findPath', () => {
  it('follows the road at road speed (gate → north forest, 10 km at 4 km/h)', () => {
    const path = findPath(grid, { x: 30, y: 70 }, { x: 30, y: 60 });
    expect(path).not.toBeNull();
    expect(path!.total_distance_km).toBeCloseTo(10, 0);
    expect(path!.total_seconds).toBeGreaterThan(8900);
    expect(path!.total_seconds).toBeLessThan(9100);
  });

  it('is a consistent polyline: legs match points and sum to the totals', () => {
    const path = findPath(grid, { x: 30, y: 70 }, { x: 80, y: 40 })!;
    expect(path.segments).toHaveLength(path.points.length - 1);
    expect(path.segments.reduce((s, g) => s + g.seconds, 0)).toBe(path.total_seconds);
    expect(path.points[0]).toEqual({ x: 30, y: 70 });
    expect(path.points.at(-1)).toEqual({ x: 80, y: 40 });
    expect(sampleAt(path, path.total_seconds)).toEqual({ x: 80, y: 40 });
  });

  it('crosses the river only at the ford and never enters water', () => {
    const path = findPath(grid, { x: 40, y: 57 }, { x: 70, y: 57 })!;
    for (const p of path.points) expect(grid.speedAt(p)).toBeGreaterThan(0);
    // the river wall (x 48-49) is open only at y 52-56: the polyline crosses x = 49 there
    const cross = path.points.flatMap((a, k) => {
      const b = path.points[k + 1];
      if (!b || Math.min(a.x, b.x) > 49 || Math.max(a.x, b.x) < 49) return [];
      return [a.y + ((b.y - a.y) * (49 - a.x)) / (b.x - a.x)];
    });
    expect(cross).toHaveLength(1);
    expect(cross[0]).toBeGreaterThanOrEqual(52);
    expect(cross[0]).toBeLessThanOrEqual(57);
  });

  it('is unreachable into water and off the map', () => {
    expect(findPath(grid, { x: 30, y: 70 }, { x: 60, y: 50 })).toBeNull();
    expect(findPath(grid, { x: 30, y: 70 }, { x: 120, y: 5 })).toBeNull();
  });
});
