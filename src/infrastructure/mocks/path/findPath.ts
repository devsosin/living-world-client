import type { MapPoint } from '@/domain/map';
import type { PathView } from '@/domain/path';
import type { TerrainGrid } from './terrainGrid';
import { BASE_SPEED_KMH } from './terrainGrid';

const DIRS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/** Seconds to step between two neighbouring cell centres. */
function stepSeconds(grid: TerrainGrid, ax: number, ay: number, bx: number, by: number): number {
  const v = (grid.speedAtCell(ax, ay) + grid.speedAtCell(bx, by)) / 2;
  return (Math.hypot(bx - ax, by - ay) / (BASE_SPEED_KMH * v)) * 3600;
}

/** 8-direction A* over cell centres; returns the cell chain from start to goal, or null. */
function searchCells(grid: TerrainGrid, from: [number, number], to: [number, number]) {
  const { size } = grid;
  const key = (x: number, y: number) => y * size + x;
  const best = new Map<number, number>([[key(...from), 0]]);
  const prev = new Map<number, number>();
  const heuristic = (x: number, y: number) =>
    (Math.hypot(to[0] - x, to[1] - y) / (BASE_SPEED_KMH * 1)) * 3600;
  const open: { x: number; y: number; g: number; f: number }[] = [
    { x: from[0], y: from[1], g: 0, f: heuristic(...from) },
  ];
  while (open.length > 0) {
    let at = 0;
    for (const [i, n] of open.entries()) if (n.f < (open[at]?.f ?? Infinity)) at = i;
    const cur = open.splice(at, 1)[0];
    if (!cur) break;
    if (cur.g > (best.get(key(cur.x, cur.y)) ?? Infinity)) continue;
    if (cur.x === to[0] && cur.y === to[1]) {
      const chain: [number, number][] = [];
      for (let k: number | undefined = key(cur.x, cur.y); k !== undefined; k = prev.get(k)) {
        chain.push([k % size, Math.floor(k / size)]);
      }
      return chain.reverse();
    }
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (grid.speedAtCell(nx, ny) <= 0) continue;
      if (
        dx !== 0 &&
        dy !== 0 &&
        (grid.speedAtCell(cur.x + dx, cur.y) <= 0 || grid.speedAtCell(cur.x, cur.y + dy) <= 0)
      ) {
        continue; // no cutting corners around water
      }
      const g = cur.g + stepSeconds(grid, cur.x, cur.y, nx, ny);
      if (g >= (best.get(key(nx, ny)) ?? Infinity)) continue;
      best.set(key(nx, ny), g);
      prev.set(key(nx, ny), key(cur.x, cur.y));
      open.push({ x: nx, y: ny, g, f: g + heuristic(nx, ny) });
    }
  }
  return null;
}

/** Greedy shortcut: jump to the farthest point that a straight line reaches no slower than the walk. */
function simplify(grid: TerrainGrid, pts: MapPoint[]): MapPoint[] {
  const out: MapPoint[] = [];
  let i = 0;
  while (i < pts.length - 1) {
    out.push(pts[i] as MapPoint);
    let next = i + 1;
    let walked = 0;
    const gain: number[] = [0];
    for (let j = i + 1; j < pts.length; j++) {
      walked += grid.lineSeconds(pts[j - 1] as MapPoint, pts[j] as MapPoint) ?? Infinity;
      gain.push(walked);
    }
    for (let j = pts.length - 1; j > i + 1; j--) {
      const direct = grid.lineSeconds(pts[i] as MapPoint, pts[j] as MapPoint);
      if (direct !== null && direct <= (gain[j - i] ?? Infinity) * 1.02) {
        next = j;
        break;
      }
    }
    i = next;
  }
  out.push(pts[pts.length - 1] as MapPoint);
  return out;
}

/** Mock stand-in for the server's A* pathfinding; null = unreachable (water, enclosed, off-grid). */
export function findPath(grid: TerrainGrid, from: MapPoint, to: MapPoint): PathView | null {
  const inMap = (p: MapPoint) => p.x >= 0 && p.y >= 0 && p.x <= grid.size && p.y <= grid.size;
  if (!inMap(from) || !inMap(to) || grid.speedAt(to) <= 0) return null;
  const a = grid.cellOf(from);
  const b = grid.cellOf(to);
  const cells = searchCells(grid, a, b);
  if (!cells) return null;
  const inner = cells.slice(1, -1).map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 }));
  const points = simplify(grid, [from, ...inner, to]);
  const segments = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const p = points[i] as MapPoint;
    const q = points[i + 1] as MapPoint;
    const seconds = grid.lineSeconds(p, q) ?? 0;
    segments.push({ distance_km: round1(Math.hypot(q.x - p.x, q.y - p.y)), seconds });
  }
  return {
    mode: 'walk',
    points,
    segments,
    total_seconds: segments.reduce((s, g) => s + g.seconds, 0),
    total_distance_km: round1(segments.reduce((s, g) => s + g.distance_km, 0)),
  };
}

const round1 = (v: number) => Math.round(v * 10) / 10;
