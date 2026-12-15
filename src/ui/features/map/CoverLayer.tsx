import { useAssetManifest } from '@/ui/hooks/assetsContext';
import { TerrainLayer } from './TerrainLayer';
import type { Terrain } from '@/domain/map';

/**
 * Base of the map: the painted cover `map.world_base` (manifest) stretched over its `bounds` in map
 * units, drawn below everything else. Without it (no manifest, asset missing) the SVG terrain
 * rectangles are the fallback. The cover is decoration; markers and routes keep their coordinates.
 */
export function CoverLayer({ terrain }: { terrain: Terrain | null }) {
  const cover = useAssetManifest()?.map?.world_base;
  if (!cover) return <TerrainLayer terrain={terrain} />;
  const [x0, y0, x1, y1] = cover.bounds;
  return (
    <image
      data-testid="map-cover"
      href={`/assets/${cover.src}`}
      x={x0}
      y={y0}
      width={x1 - x0}
      height={y1 - y0}
      preserveAspectRatio="none"
      pointerEvents="none"
      aria-hidden="true"
    />
  );
}
