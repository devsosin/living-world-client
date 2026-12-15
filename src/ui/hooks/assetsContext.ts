import { createContext, useContext } from 'react';
import type { AssetManifest } from '@/domain/assets';

/** The loaded art manifest, or `null` while loading / when no assets exist (icons draw fallbacks). */
export const AssetsContext = createContext<AssetManifest | null>(null);

export function useAssetManifest(): AssetManifest | null {
  return useContext(AssetsContext);
}
