const STORAGE_KEY = 'living-world:dismissed-dungeon-outcome';

/** The key of the dungeon summary the player closed, kept across reloads. Storage may be blocked or full: then it lives in memory only. */
export function loadDismissedOutcome(): string {
  try {
    return globalThis.localStorage?.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveDismissedOutcome(key: string): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, key);
  } catch {
    /* in-memory state still hides it for this session */
  }
}
