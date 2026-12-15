import { iconFrame } from '@/domain/assets';
import { useAssetManifest } from '@/ui/hooks/assetsContext';

/**
 * One atlas frame inside an SVG (map markers): a nested `<svg>` whose viewBox is the frame, so the
 * atlas is clipped to it and drawn pixelated. `x`/`y`/`size` are in the parent's units (the frame is
 * square). Returns `null` when there is no such frame, so the caller draws its own fallback.
 */
export function AtlasSvgIcon({
  group,
  name,
  x,
  y,
  size,
}: {
  group: string;
  name: string;
  x: number;
  y: number;
  size: number;
}) {
  const f = iconFrame(useAssetManifest(), group, name);
  if (!f) return null;
  return (
    <svg
      x={x}
      y={y}
      width={size}
      height={size}
      viewBox={`${f.x} ${f.y} ${f.frame[0]} ${f.frame[1]}`}
      aria-hidden="true"
      overflow="hidden"
      style={{ imageRendering: 'pixelated' }}
    >
      <image
        href={`/assets/${f.atlas}`}
        width={f.atlasSize[0]}
        height={f.atlasSize[1]}
        style={{ imageRendering: 'pixelated' }}
      />
    </svg>
  );
}
