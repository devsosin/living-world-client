import { sampleAt } from '@/domain/path';
import { MOCK_MAP } from '../seed';
import { findPath } from './findPath';
import { TerrainGrid } from './terrainGrid';

const grid = new TerrainGrid(MOCK_MAP);

describe('mock findPath', () => {
  it('follows the road at road speed (gate → north forest, 35 km at 4 km/h)', () => {
    const path = findPath(grid, { x: 30, y: 70 }, { x: 30, y: 35 });
    expect(path).not.toBeNull();
    expect(path!.total_distance_km).toBeCloseTo(35, 0);
    expect(path!.total_seconds).toBeGreaterThan(31000);
    expect(path!.total_seconds).toBeLessThan(33000);
  });

  it('is a consistent polyline: legs match points and sum to the totals', () => {
    const path = findPath(grid, { x: 30, y: 70 }, { x: 80, y: 40 })!;
    expect(path.segments).toHaveLength(path.points.length - 1);
    expect(path.segments.reduce((s, g) => s + g.seconds, 0)).toBe(path.total_seconds);
    expect(path.points[0]).toEqual({ x: 30, y: 70 });
    expect(path.points.at(-1)).toEqual({ x: 80, y: 40 });
    expect(sampleAt(path, path.total_seconds)).toEqual({ x: 80, y: 40 });
  });

  it('walks around the lake instead of through it', () => {
    const path = findPath(grid, { x: 40, y: 57 }, { x: 70, y: 57 })!;
    for (const p of path.points) expect(grid.speedAt(p)).toBeGreaterThan(0);
    expect(path.total_distance_km).toBeGreaterThan(40);
  });

  it('is unreachable into water and off the map', () => {
    expect(findPath(grid, { x: 30, y: 70 }, { x: 50, y: 55 })).toBeNull();
    expect(findPath(grid, { x: 30, y: 70 }, { x: 120, y: 5 })).toBeNull();
  });
});
