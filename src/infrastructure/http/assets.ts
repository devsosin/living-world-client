import type { AssetsPort } from '@/application/ports';
import { parseManifest } from '@/domain/assets';

/**
 * Loads the art manifest. A missing file, a non-JSON answer (the SPA fallback page in dev) or a
 * malformed body all mean "no assets": the UI keeps drawing its fallbacks.
 */
export function createHttpAssets(base = '/assets'): AssetsPort {
  return {
    async getManifest() {
      try {
        const res = await fetch(`${base}/manifest.json?v=1`);
        if (!res.ok) return null;
        return parseManifest(await res.json());
      } catch {
        return null;
      }
    },
  };
}
