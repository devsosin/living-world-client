import type { Terrain } from '@/domain/map';
import { TERRAIN_STYLE } from './terrainStyle';

/** Painted terrain: the base colour over the whole map, then each rectangle in order (later wins). */
export function TerrainLayer({ terrain }: { terrain: Terrain | null }) {
  const size = terrain?.size ?? 100;
  const base = terrain?.base ?? 'plain';
  return (
    <g data-testid="terrain" pointerEvents="none">
      <rect width={size} height={size} className={TERRAIN_STYLE[base].fill} />
      {terrain?.rects.map((r, i) => (
        <rect
          key={i}
          data-terrain={r.terrain}
          x={r.x[0]}
          y={r.y[0]}
          width={r.x[1] - r.x[0] + 1}
          height={r.y[1] - r.y[0] + 1}
          className={TERRAIN_STYLE[r.terrain].fill}
        />
      ))}
    </g>
  );
}
