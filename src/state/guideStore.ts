import { createStore } from 'zustand/vanilla';
import { NEW_GUIDE_PROGRESS, type GuideProgress } from '@/domain/guide';
import { loadGuideProgress, saveGuideProgress } from './guideStorage';

/** UI-only: which first-run guide cards the current character has closed. */
export interface GuideState {
  /** Character the progress belongs to; null until `open`. */
  characterId: string | null;
  progress: GuideProgress;
  /** Loads the saved progress of `characterId` (no-op when already loaded). */
  open(characterId: string): void;
  dismissStep(id: string): void;
  /** "다시 보지 않기": no more cards for this character. */
  hideForever(): void;
}

export const guideStore = createStore<GuideState>()((set, get) => {
  const update = (progress: GuideProgress) => {
    const { characterId } = get();
    if (characterId === null) return;
    saveGuideProgress(characterId, progress);
    set({ progress });
  };
  return {
    characterId: null,
    progress: NEW_GUIDE_PROGRESS,
    open: (characterId) => {
      if (get().characterId === characterId) return;
      set({ characterId, progress: loadGuideProgress(characterId) });
    },
    dismissStep: (id) => {
      const { progress } = get();
      if (!progress.dismissed.includes(id))
        update({ ...progress, dismissed: [...progress.dismissed, id] });
    },
    hideForever: () => update({ ...get().progress, off: true }),
  };
});
