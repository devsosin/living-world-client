import { NEW_GUIDE_PROGRESS, type GuideProgress } from '@/domain/guide';

const key = (characterId: string) => `living-world:guide:${characterId}`;

/** Guide progress of one character, kept across reloads. Storage may be blocked or corrupt: then the guide starts over. */
export function loadGuideProgress(characterId: string): GuideProgress {
  try {
    const raw = globalThis.localStorage?.getItem(key(characterId));
    if (!raw) return NEW_GUIDE_PROGRESS;
    const v: unknown = JSON.parse(raw);
    if (typeof v !== 'object' || v === null) return NEW_GUIDE_PROGRESS;
    const { dismissed, off } = v as Partial<GuideProgress>;
    return {
      dismissed: Array.isArray(dismissed) ? dismissed.filter((d) => typeof d === 'string') : [],
      off: off === true,
    };
  } catch {
    return NEW_GUIDE_PROGRESS;
  }
}

export function saveGuideProgress(characterId: string, progress: GuideProgress): void {
  try {
    globalThis.localStorage?.setItem(key(characterId), JSON.stringify(progress));
  } catch {
    /* in-memory state still hides it for this session */
  }
}
