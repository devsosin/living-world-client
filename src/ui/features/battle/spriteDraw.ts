import type { SpriteSheet } from '@/domain/assets';

/** Where a unit's sheet and scale come from; `unitsPerArtPx` is a whole zoom divided by pixels per map unit. */
export interface SpriteDraw {
  sheet: SpriteSheet;
  /** Weapon overlay on the same grid as `sheet`, drawn right over the body (design/25). */
  weapon?: SpriteSheet | null;
  /** Map units per art pixel, so one art pixel is a whole number of screen pixels. */
  unitsPerArtPx: number;
}

/** Height of the frame above the unit position, in map units (where the HP bar sits). */
export const spriteTop = ({ sheet, unitsPerArtPx }: SpriteDraw) => sheet.anchor[1] * unitsPerArtPx;
