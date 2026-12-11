import type { EventKind, WorldEvent } from './events';

/** Keep the log bounded; older entries scroll out of memory, not out of the server's record. */
export const MAX_LOG_ENTRIES = 200;

/** Merge confirmed events into the log: ordered by `seq`, duplicates (replays) dropped. */
export function mergeEvents(
  log: readonly WorldEvent[],
  incoming: readonly WorldEvent[],
): WorldEvent[] {
  const bySeq = new Map<number, WorldEvent>();
  for (const e of [...log, ...incoming]) bySeq.set(e.seq, e);
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq).slice(-MAX_LOG_ENTRIES);
}

const KIND_LABELS: Record<EventKind, string> = {
  move_started: '이동',
  move_completed: '도착',
  move_cancelled: '취소',
  encounter_started: '조우',
  unit_enlisted: '편입',
  state_changed: '상태',
  battle_started: '전투 시작',
  battle_ended: '전투 종료',
};

export function eventLabel(kind: EventKind): string {
  return KIND_LABELS[kind];
}

/** Events the player must notice get emphasis; the wording is always the server's `text`. */
export function isHighlighted(kind: EventKind): boolean {
  return (
    kind === 'encounter_started' ||
    kind === 'unit_enlisted' ||
    kind === 'battle_started' ||
    kind === 'battle_ended'
  );
}
