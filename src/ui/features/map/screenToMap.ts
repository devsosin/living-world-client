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
