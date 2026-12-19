import { useStore } from 'zustand';
import { guideStore, type GuideState } from '@/state/guideStore';

export function useGuideStore<T>(selector: (s: GuideState) => T): T {
  return useStore(guideStore, selector);
}
