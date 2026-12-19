import type { CSSProperties } from 'react';
import type { SpriteSheet } from '@/domain/assets';
import { findBackSheet } from '@/domain/battle';
import { useAssetManifest } from '@/ui/hooks/assetsContext';
import { useSnapshot } from '@/ui/hooks/useSnapshot';

/** On-screen size of a 32 px frame (whole-number scale keeps the pixels crisp). */
const SCALE = 2;

/**
 * Back sheet of the character's job (`characters_back/<job>_back`, else `adventurer_back`) when it exists, else the side sheet
 * (`characters/adventurer`) as the fallback (design/29 5.5). Null = no art at all.
 */
export function useSceneSheet(): { sheet: SpriteSheet; back: boolean } | null {
  const manifest = useAssetManifest();
  const job = useSnapshot().data?.character.job;
  const back = findBackSheet(manifest, job);
  if (back) return { sheet: back, back: true };
  const side = manifest?.sprites?.characters?.adventurer;
  return side ? { sheet: side, back: false } : null;
}

/**
 * The player's character standing at (`x`, `y`) (0..1 of the stage; feet at that point). `moving` plays the walk
 * row, otherwise idle with a small breathing motion. Reduced motion shows frame 1 (CSS media query).
 */
export function SceneCharacter({
  x,
  y,
  moving,
  run = false,
  fps: fpsOverride,
  className = '',
}: {
  x: number;
  y: number;
  moving: boolean;
  /** Moving fast: the walk plays 1.5x faster and the fallback shake doubles. */
  run?: boolean;
  /** Frame rate of the moving row, instead of the sheet's own. */
  fps?: number;
  className?: string;
}) {
  const art = useSceneSheet();
  const pos: CSSProperties = { left: `${x * 100}%`, top: `${y * 100}%` };
  if (!art) {
    return (
      <span
        data-testid="scene-character"
        aria-hidden
        className={`absolute -translate-x-1/2 -translate-y-full text-4xl drop-shadow ${className}`}
        style={pos}
      >
        🧍
      </span>
    );
  }
  const { sheet } = art;
  const [fw, fh] = sheet.frame;
  const anim = sheet.animations[moving ? 'move' : 'idle'] ?? sheet.animations.idle;
  const row = anim?.row ?? 0;
  const frames = anim?.frames ?? 1;
  const fps = ((moving && fpsOverride) || anim?.fps || 6) * (moving && run ? 1.5 : 1);
  // Without a back sheet the side walk gets a CSS up-down shake instead (the back sheet bobs inside its frames).
  const shake = moving && !art.back;
  return (
    <div
      data-testid="scene-character"
      data-sheet={art.back ? 'back' : 'side'}
      aria-hidden
      className={`absolute -translate-x-1/2 ${shake ? 'scene-shake' : moving ? '' : 'scene-breathe'} ${className}`}
      style={{
        ...(pos as CSSProperties),
        ...({ '--scene-shake': run ? '0.25s' : '0.5s' } as CSSProperties),
        width: fw * SCALE,
        height: fh * SCALE,
        marginTop: -(sheet.anchor[1] * SCALE),
      }}
    >
      <div
        className="scene-sprite origin-top-left"
        style={
          {
            width: fw,
            height: fh,
            backgroundImage: `url(/assets/${sheet.src})`,
            backgroundPosition: `0 -${row * fh}px`,
            backgroundRepeat: 'no-repeat',
            imageRendering: 'pixelated',
            transform: `scale(${SCALE})`,
            '--scene-fw': fw,
            '--scene-n': frames,
            '--scene-dur': `${frames / fps}s`,
          } as CSSProperties
        }
      />
    </div>
  );
}
