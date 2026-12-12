import type { GameMap, MapPoint, Terrain, TerrainKind } from '@/domain/map';

/** Speed multipliers (design/03 "속도 배율", values are design hypotheses); 0 = impassable. */
export const TERRAIN_SPEED: Record<TerrainKind, number> = {
  plain: 0.7,
  forest: 0.5,
  hills: 0.5,
  swamp: 0.35,
  mountains: 0.3,
  water: 0,
};
export const ROAD_SPEED = 1;
/** km/h on a road (design/04). */
export const BASE_SPEED_KMH = 4;

const ROAD_SAMPLE = 0.25;

/** The map as a square grid of speed multipliers; roads (open routes) override the terrain. */
export class TerrainGrid {
  readonly size: number;
  private readonly speed: Float32Array;

  constructor(map: GameMap) {
    const terrain: Terrain = map.terrain ?? { size: 100, base: 'plain', rects: [] };
    this.size = terrain.size;
    this.speed = new Float32Array(this.size * this.size).fill(TERRAIN_SPEED[terrain.base]);
    for (const r of terrain.rects) {
      for (let y = r.y[0]; y <= r.y[1]; y++) {
        for (let x = r.x[0]; x <= r.x[1]; x++) {
          if (this.inside(x, y)) this.speed[y * this.size + x] = TERRAIN_SPEED[r.terrain];
        }
      }
    }
    this.paintRoads(map);
  }

  private inside(cx: number, cy: number): boolean {
    return cx >= 0 && cy >= 0 && cx < this.size && cy < this.size;
  }

  private paintRoads(map: GameMap): void {
    const at = new Map(map.locations.map((l) => [l.id, l.point]));
    for (const route of map.routes) {
      const a = at.get(route.a);
      const b = at.get(route.b);
      if (route.blocked || !a || !b) continue;
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / ROAD_SAMPLE);
      for (let i = 0; i <= steps; i++) {
        const t = steps === 0 ? 0 : i / steps;
        const cx = Math.min(this.size - 1, Math.floor(a.x + (b.x - a.x) * t));
        const cy = Math.min(this.size - 1, Math.floor(a.y + (b.y - a.y) * t));
        this.speed[cy * this.size + cx] = ROAD_SPEED;
      }
    }
  }

  /** Cell index of a map point (clamped to the grid; the map edge belongs to the last cell). */
  cellOf(p: MapPoint): [number, number] {
    const clamp = (v: number) => Math.min(this.size - 1, Math.max(0, Math.floor(v)));
    return [clamp(p.x), clamp(p.y)];
  }

  speedAtCell(cx: number, cy: number): number {
    return this.inside(cx, cy) ? (this.speed[cy * this.size + cx] ?? 0) : 0;
  }

  speedAt(p: MapPoint): number {
    const [cx, cy] = this.cellOf(p);
    return this.speedAtCell(cx, cy);
  }

  /**
   * Game seconds to walk the straight line a → b, or null if it crosses an impassable cell.
   * Sampled every `ROAD_SAMPLE` km; each sample uses the cell it falls in.
   */
  lineSeconds(a: MapPoint, b: MapPoint): number | null {
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.ceil(dist / ROAD_SAMPLE));
    const step = dist / steps;
    let hours = 0;
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const v = this.speedAt({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      if (v <= 0) return null;
      hours += step / (BASE_SPEED_KMH * v);
    }
    return Math.round(hours * 3600);
  }
}
