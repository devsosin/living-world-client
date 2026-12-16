import { useEffect, useState, type ReactNode } from 'react';
import { sceneOf } from '@/domain/assets';
import type { TimeOfDay } from '@/domain/clock';
import { useAssetManifest } from '@/ui/hooks/assetsContext';

/** Colour wash per time of day (design/29 5.2); daytime has none. */
const TINT: Record<TimeOfDay, string> = {
  새벽: 'rgba(120,130,200,0.18)',
  아침: 'transparent',
  낮: 'transparent',
  저녁: 'rgba(240,140,60,0.22)',
  밤: 'rgba(10,20,60,0.5)',
};

/**
 * 16:9 stage with the painted scene behind its children and a time-of-day tint over it. No painting
 * for `sceneId` (no manifest, unknown id, no terrain data) -> a flat ground colour instead.
 * `data-scene` carries the id for tests.
 */
export function SceneBackdrop({
  sceneId,
  time,
  className,
  freeHeight = false,
  children,
  ...rest
}: {
  sceneId: string | null;
  time: TimeOfDay;
  className?: string;
  /** No 16:9 box: the caller sets the height (the painting is cropped to fit). */
  freeHeight?: boolean;
  children?: ReactNode;
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'className' | 'children'>) {
  const scene = sceneOf(useAssetManifest(), sceneId ?? undefined);
  const src = scene?.src ?? null;
  // A new painting fades in (0.6 s) over the old one, which stays underneath until the fade is done.
  const [shown, setShown] = useState<{ src: string | null; prev: string | null }>({
    src,
    prev: null,
  });
  if (shown.src !== src) setShown({ src, prev: shown.src });
  useEffect(() => {
    if (shown.prev === null) return;
    const t = setTimeout(() => setShown((s) => ({ ...s, prev: null })), 650);
    return () => clearTimeout(t);
  }, [shown.prev]);
  return (
    <div
      {...rest}
      data-scene={scene ? sceneId : 'flat'}
      className={`relative ${freeHeight ? '' : 'aspect-video'} w-full overflow-hidden bg-gradient-to-b from-sky-950 to-emerald-950 ${className ?? ''}`}
    >
      {shown.prev && (
        <img
          src={`/assets/${shown.prev}`}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
      {src && (
        <img
          key={src}
          src={`/assets/${src}`}
          alt=""
          draggable={false}
          className={`absolute inset-0 h-full w-full object-cover ${shown.prev ? 'scene-fade-in' : ''}`}
        />
      )}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ backgroundColor: TINT[time] }}
      />
      {children}
    </div>
  );
}
