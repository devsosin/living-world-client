import type { NearbyEntry } from '@/domain/nearby';
import { AtlasIcon } from '@/ui/common/AtlasIcon';
import { kindIcon } from '@/ui/common/nearbyTone';

/**
 * Kind icon of a nearby entry: the `nearby` atlas frame (32x32), or the emoji for kinds without one
 * (traveller, sign, landmark: their originals are not usable yet).
 */
export function NearbyIcon({ kind, scale = 1 }: { kind: NearbyEntry['kind']; scale?: number }) {
  return (
    <AtlasIcon
      group="nearby"
      name={`nearby_${kind}`}
      scale={scale}
      fallback={<span aria-hidden>{kindIcon(kind)}</span>}
    />
  );
}
