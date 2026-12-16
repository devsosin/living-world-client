import type { Vec2 } from '@/domain/battle';

/** Half the width of a sprite's figure in art pixels, for keeping units inside the field. */
export const FIGURE_HALF_ART_PX = 12;

/**
 * Display-only shift that keeps a unit's drawing (sprite + HP bar above it, or glyph) inside the
 * field: a unit near an edge would otherwise stick out over the border. The server position is untouched.
 */
export function insideFieldAt(
  pos: Vec2,
  defeated: boolean,
  width: number,
  height: number,
  {
    glyphScale,
    sprite,
    unitsPerArtPx,
  }: { glyphScale: number; sprite: boolean; unitsPerArtPx: number },
): Vec2 {
  if (defeated) return [0, 0];
  const barUp = 0.85 * glyphScale;
  const up = (sprite ? 28 * unitsPerArtPx : 1.1 * glyphScale) + barUp;
  const half = Math.max(
    sprite ? FIGURE_HALF_ART_PX * unitsPerArtPx : 0.9 * glyphScale,
    1.1 * glyphScale,
  );
  const [x, y] = pos;
  const dx = Math.max(0, half - x) - Math.max(0, x + half - width);
  const dy = Math.max(0, up - y);
  return [dx, Math.min(dy, Math.max(0, height - y - 1))];
}
