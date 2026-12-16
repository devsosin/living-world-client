import { integerZoom } from '@/domain/battle';
import type { AssetManifest } from '@/domain/assets';

/** Empty margin around the field, in map units (both renderers). */
export const PAD = 1;
/** Smallest label size on screen; on a phone the field is scaled down, so map-unit text is enlarged. */
export const MIN_LABEL_PX = 11;
export const BASE_LABEL_UNITS = 0.75;
/** Smallest unit body radius on screen: the 48×32 field is shrunk on a phone, so glyphs are enlarged. */
export const MIN_BODY_PX = 7;
export const BODY_UNITS = 0.65;
/** A 32×32 sprite frame should be about this many battlefield cells (map units) tall (the figure inside is ~60% of it), in whole zoom steps. */
const FRAME_UNITS = 4;
const FRAME_ART_PX = 32;
/** Never below 2× for a few units: on a phone (about 7 px per unit) a 1× sprite is a speck. */
const MIN_ZOOM = 2;
/** From this many units on, 2× sprites on a small field pile up (a 2× frame is a quarter of a phone field): allow 1×. */
export const CROWD = 7;

/** The painted background of the server's `setting.terrain`, or null (no field, unknown key, no manifest): plain field. */
export function backgroundOf(
  manifest: AssetManifest | null | undefined,
  terrain: string | undefined,
) {
  return terrain && manifest?.battlefields && Object.hasOwn(manifest.battlefields, terrain)
    ? manifest.battlefields[terrain]!
    : null;
}

/** From this many units on the canvas field draws sprites at 1× at most: thousands of 64 px sprites overdraw each other into a blob and cost the most to paint. */
export const LOD_UNITS = 400;

/** Sizes shared by the SVG and canvas fields, from the rendered pixels per map unit (0 = not measured). */
export function fieldScale(px: number, unitCount: number, artPx: number, maxZoom = Infinity) {
  const zoom = Math.min(
    maxZoom,
    Math.max(unitCount >= CROWD ? 1 : MIN_ZOOM, integerZoom(px, FRAME_ART_PX / FRAME_UNITS)),
  );
  return {
    /** Screen pixels per art pixel (a whole number: crisp, square pixels). */
    zoom,
    unitsPerArtPx: zoom / (px > 0 ? px : artPx),
    fontSize: px > 0 ? Math.max(BASE_LABEL_UNITS, MIN_LABEL_PX / px) : BASE_LABEL_UNITS,
    glyphScale: px > 0 ? Math.max(1, MIN_BODY_PX / (BODY_UNITS * px)) : 1,
  };
}
