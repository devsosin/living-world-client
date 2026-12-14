import type { MapLayers } from '@/state/uiStore';
import { useUiStore } from '@/ui/hooks/useUiStore';

const LAYERS: { key: keyof MapLayers; label: string }[] = [
  { key: 'territory', label: '영토' },
  { key: 'incidents', label: '사건' },
];

/** Show/hide the territory tint and event pins. Hidden until the server sends a `world` block. */
export function LayerToggles({ hasWorld }: { hasWorld: boolean }) {
  const layers = useUiStore((s) => s.mapLayers);
  const set = useUiStore((s) => s.setMapLayer);
  if (!hasWorld) return null;
  return (
    <div role="group" aria-label="지도 레이어" className="flex gap-2 text-sm">
      {LAYERS.map(({ key, label }) => (
        <button
          key={key}
          type="button"
          aria-pressed={layers[key]}
          onClick={() => set(key, !layers[key])}
          className={`min-h-11 rounded border px-3 ${layers[key] ? 'border-amber-300 bg-neutral-800' : 'border-neutral-600 text-neutral-400'}`}
        >
          {label} {layers[key] ? '켬' : '끔'}
        </button>
      ))}
    </div>
  );
}
