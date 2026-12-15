import { speciesSheet } from '@/domain/assets';
import { useAssetManifest } from '@/ui/hooks/assetsContext';

const BOX = 48;

/**
 * First idle frame of the species sprite sheet (`sprites/monsters|bosses/<id>.png`, found by the
 * server id), scaled into a square box. No sheet for this id -> a plain glyph.
 */
export function SpeciesThumb({ id }: { id: string }) {
  const sheet = speciesSheet(useAssetManifest(), id);
  if (!sheet) {
    return (
      <span
        aria-hidden="true"
        className="flex shrink-0 items-center justify-center rounded bg-neutral-700 text-xl"
        style={{ width: BOX, height: BOX }}
      >
        🐾
      </span>
    );
  }
  const [w, h] = sheet.frame;
  const row = sheet.animations.idle?.row ?? 0;
  const k = BOX / Math.max(w, h);
  return (
    <span
      aria-hidden="true"
      className="relative shrink-0 overflow-hidden rounded bg-neutral-700"
      style={{ width: BOX, height: BOX }}
    >
      <span
        className="absolute top-1/2 left-1/2 block"
        style={{
          width: w,
          height: h,
          backgroundImage: `url(/assets/${sheet.src})`,
          backgroundPosition: `0 -${row * h}px`,
          backgroundRepeat: 'no-repeat',
          imageRendering: 'pixelated',
          transform: `translate(-50%, -50%) scale(${k})`,
        }}
      />
    </span>
  );
}
