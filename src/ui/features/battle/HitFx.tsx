import { fxFrame, fxSheetSize, type HitEffect } from '@/domain/battle';
import type { FxSheet } from '@/domain/assets';

/** Where the effect's centre sits above the unit position, in art pixels (about mid-body). */
const LIFT_ART_PX = 12;

/**
 * A one-shot effect (hit sparks) drawn over its target. The effect plays from the server's hit
 * event on the tick timeline and disappears after the last frame; it decides nothing.
 */
export function HitFx({
  effect,
  sheet,
  at,
  unitsPerArtPx: s,
}: {
  effect: HitEffect;
  sheet: FxSheet;
  /** Where the target is now (falls back to where it stood at the hit). */
  at: readonly [number, number];
  unitsPerArtPx: number;
}) {
  const frame = fxFrame(sheet, effect.elapsedMs);
  if (frame === null) return null;
  const [fw, fh] = sheet.frame;
  const [sw, sh] = fxSheetSize(sheet);
  return (
    <svg
      data-testid="hit-fx"
      data-frame={frame}
      x={at[0] - (fw / 2) * s}
      y={at[1] - (fh / 2 + LIFT_ART_PX) * s}
      width={fw * s}
      height={fh * s}
      viewBox={`${frame * fw} 0 ${fw} ${fh}`}
      shapeRendering="crispEdges"
      pointerEvents="none"
    >
      <image
        href={`/assets/${sheet.src}`}
        width={sw}
        height={sh}
        style={{ imageRendering: 'pixelated' }}
      />
    </svg>
  );
}
