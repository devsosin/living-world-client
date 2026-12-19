import type { MapLayers } from '@/state/uiStore';
import { useUiStore } from '@/ui/hooks/useUiStore';

const LAYERS: { key: keyof MapLayers; label: string }[] = [
  { key: 'territory', label: '영토' },
  { key: 'incidents', label: '사건' },
  { key: 'warFront', label: '전선' },
];

/**
 * Compact switches for the territory tint and event pins, drawn over the map. Hidden until the
 * server sends a `world` block.
 */
export function LayerToggles({ hasWorld }: { hasWorld: boolean }) {
  const layers = useUiStore((s) => s.mapLayers);
  const set = useUiStore((s) => s.setMapLayer);
  if (!hasWorld) return null;
  return (
    <div role="group" aria-label="지도 레이어" className="flex gap-1 text-xs">
      {LAYERS.map(({ key, label }) => {
        const on = layers[key];
        return (
          <button
            key={key}
            type="button"
            role="switch"
            aria-checked={on}
            onClick={() => set(key, !on)}
            className={`flex min-h-8 pointer-coarse:min-h-11 items-center gap-1.5 rounded-full border bg-neutral-900/90 py-1 pr-2.5 pl-1.5 ${on ? 'border-amber-300 text-neutral-100' : 'border-neutral-600 text-neutral-400'}`}
          >
            <span
              aria-hidden="true"
              className={`relative h-3.5 w-6 rounded-full ${on ? 'bg-amber-300' : 'bg-neutral-600'}`}
            >
              <span
                className={`absolute top-0.5 size-2.5 rounded-full bg-neutral-950 transition-[left] ${on ? 'left-3' : 'left-0.5'}`}
              />
            </span>
            {label}
          </button>
        );
      })}
    </div>
  );
}
