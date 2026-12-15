const KEY = 'lw.dismissedDungeonOutcome';

/** Key of the last dungeon summary the player closed; '' when none or storage is unavailable. */
export function loadDismissedOutcome(): string {
  try {
    return globalThis.localStorage?.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveDismissedOutcome(key: string): void {
  try {
    globalThis.localStorage?.setItem(KEY, key);
  } catch {
    // Storage may be blocked (private mode); the in-memory flag still applies.
  }
}
