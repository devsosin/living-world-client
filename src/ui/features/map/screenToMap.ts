import type { MapPoint } from '@/domain/map';
import { isOnMap, toTarget } from '@/domain/mapPoint';

/** Affine matrix as in `DOMMatrix` (`x' = a*x + c*y + e`). */
export interface Matrix2D {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

/** Applies `inverse` (screen → map) to a client position; null outside the 0..100 map. */
export function applyToMap(inverse: Matrix2D, clientX: number, clientY: number): MapPoint | null {
  const x = inverse.a * clientX + inverse.c * clientY + inverse.e;
  const y = inverse.b * clientX + inverse.d * clientY + inverse.f;
  return isOnMap(x, y) ? toTarget(x, y) : null;
}

/**
 * Click/tap position → map coordinates through the zoomed layer's own screen matrix, so pan,
 * zoom and the letterboxed viewBox are all accounted for.
 */
export function screenToMap(layer: SVGGraphicsElement, clientX: number, clientY: number) {
  const ctm = layer.getScreenCTM();
  return ctm ? applyToMap(ctm.inverse(), clientX, clientY) : null;
}

/** Tap radius around a location marker, in screen px (22 = a 44 px target; design: marker hits beat the open ground). */
export const MARKER_HIT_PX = 22;

/**
 * The marker closest to a click within `radiusPx` on screen, or null. Distances are measured in
 * screen px through `toScreen` (map → client), so the radius is the same at every zoom and a
 * label or route drawn over a marker cannot take the tap away from it.
 */
export function nearestMarker<T extends { id: string; point: MapPoint }>(
  markers: readonly T[],
  toScreen: (p: MapPoint) => { x: number; y: number },
  click: { x: number; y: number },
  radiusPx: number = MARKER_HIT_PX,
): T | null {
  let best: T | null = null;
  let bestDist = radiusPx;
  for (const m of markers) {
    const s = toScreen(m.point);
    const d = Math.hypot(s.x - click.x, s.y - click.y);
    if (d <= bestDist) {
      best = m;
      bestDist = d;
    }
  }
  return best;
}
