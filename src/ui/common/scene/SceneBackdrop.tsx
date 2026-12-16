import type { ReactNode } from 'react';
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
  children,
  ...rest
}: {
  sceneId: string | null;
  time: TimeOfDay;
  className?: string;
  children?: ReactNode;
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'className' | 'children'>) {
  const scene = sceneOf(useAssetManifest(), sceneId ?? undefined);
  return (
    <div
      {...rest}
      data-scene={scene ? sceneId : 'flat'}
      className={`relative aspect-video w-full overflow-hidden bg-gradient-to-b from-sky-950 to-emerald-950 ${className ?? ''}`}
    >
      {scene && (
        <img
          src={`/assets/${scene.src}`}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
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
