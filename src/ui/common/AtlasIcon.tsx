import type { ReactNode } from 'react';
import { iconFrame } from '@/domain/assets';
import { useAssetManifest } from '@/ui/hooks/assetsContext';

/**
 * Draws one icon out of its group atlas by pixel coordinates.
 *
 * CSS `background-position` rather than a canvas: icons are many small static DOM elements that sit
 * in text rows and buttons, so they inherit layout, need no draw loop or effect lifecycle and stay
 * out of the way of tests/a11y. Crispness comes from an integer `scale` (never fractional) and
 * `image-rendering: pixelated`. A canvas would only pay off for animated sprite sheets (battle field).
 * No frame for `name` (no atlas yet, unknown name) -> `fallback`, so a missing asset never breaks the UI.
 */
export function AtlasIcon({
  group,
  name,
  fallback,
  scale = 1,
  className,
}: {
  group: string;
  name: string | undefined;
  fallback: ReactNode;
  /** Whole multiplier of the frame size, or exactly 1/2 (2:1 reduction keeps square pixels). */
  scale?: number;
  className?: string;
}) {
  const f = iconFrame(useAssetManifest(), group, name);
  if (!f) return <>{fallback}</>;
  const k = scale < 1 ? 0.5 : Math.max(1, Math.round(scale));
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 align-middle ${className ?? ''}`}
      style={{
        width: f.frame[0] * k,
        height: f.frame[1] * k,
        backgroundImage: `url(/assets/${f.atlas})`,
        backgroundSize: `${f.atlasSize[0] * k}px ${f.atlasSize[1] * k}px`,
        backgroundPosition: `-${f.x * k}px -${f.y * k}px`,
        backgroundRepeat: 'no-repeat',
        imageRendering: 'pixelated',
      }}
    />
  );
}
