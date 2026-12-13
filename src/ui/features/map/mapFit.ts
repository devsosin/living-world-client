import type { MapPoint } from '@/domain/map';

export interface ViewBox {
  x: number;
  y: number;
  size: number;
}

export interface FitTransform {
  k: number;
  x: number;
  y: number;
}

/** Share of the span kept free on every side, so names beside the outer nodes fit. */
const PADDING = 0.3;
/** A lone point (or a tight pair) still gets a sensible window, in map units. */
const MIN_SPAN = 16;

/**
 * d3-style transform (`translate(x y) scale(k)`) that centres the bounding box of `points` in the
 * square `viewBox`, clamped to `[minZoom, maxZoom]`. No points: the whole map (k = 1).
 */
export function fitTransform(
  points: MapPoint[],
  viewBox: ViewBox,
  minZoom: number,
  maxZoom: number,
): FitTransform {
  if (points.length === 0) return { k: 1, x: 0, y: 0 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const span = Math.max(x1 - x0, y1 - y0, MIN_SPAN);
  const k = Math.min(maxZoom, Math.max(minZoom, viewBox.size / (span * (1 + 2 * PADDING))));
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const mid = viewBox.size / 2;
  return { k, x: viewBox.x + mid - k * cx, y: viewBox.y + mid - k * cy };
}
