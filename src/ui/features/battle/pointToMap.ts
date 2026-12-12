import type { Vec2 } from '@/domain/battle';

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Converts a click/touch position to battle-map units for an SVG drawn with
 * `viewBox="-pad -pad (w+2pad) (h+2pad)"` and `preserveAspectRatio="xMidYMid meet"` (letterboxed).
 * The result is clamped to the map; the server still validates the target.
 */
export function pointToMap(
  rect: Rect,
  map: { width: number; height: number },
  pad: number,
  clientX: number,
  clientY: number,
): Vec2 | null {
  const vw = map.width + pad * 2;
  const vh = map.height + pad * 2;
  if (rect.width <= 0 || rect.height <= 0) return null;
  const scale = Math.min(rect.width / vw, rect.height / vh);
  const offX = (rect.width - vw * scale) / 2;
  const offY = (rect.height - vh * scale) / 2;
  const x = (clientX - rect.left - offX) / scale - pad;
  const y = (clientY - rect.top - offY) / scale - pad;
  const clamp = (v: number, max: number) => Math.min(max, Math.max(0, v));
  return [clamp(x, map.width), clamp(y, map.height)];
}
