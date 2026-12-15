import { iconFrame } from '@/domain/assets';
import { useAssetManifest } from '@/ui/hooks/assetsContext';

/** Whether the manifest has this icon frame (the caller picks its fallback drawing when not). */
export function useHasIcon(group: string, name: string | undefined): boolean {
  return iconFrame(useAssetManifest(), group, name) !== null;
}
