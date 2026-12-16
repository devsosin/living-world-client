import type { ActionId } from './actions';
import type { DialogueLine, NpcHere } from './dialogue';
import type { WorldEvent } from './events';

/** The conversation on screen: every line so far and the newest one (the only one with choices). */
export interface ActiveDialogue {
  dialogueId: string;
  npcId: string;
  lines: DialogueLine[];
  current: DialogueLine;
}

/**
 * The open conversation, read from the confirmed event log (design/15 has no snapshot field for it).
 * The server stays the judge: it is open only while the newest `dialogue_line` has no later
 * `dialogue_ended` AND the server still offers `dialogue_choose` or `dialogue_end`. A stale line in
 * a restored log therefore never opens a panel the server would refuse.
 */
export function activeDialogue(
  log: readonly WorldEvent[],
  offered: readonly ActionId[],
): ActiveDialogue | null {
  if (!offered.includes('dialogue_choose') && !offered.includes('dialogue_end')) return null;
  const lastLine = log.findLast((e) => e.kind === 'dialogue_line');
  if (!lastLine || lastLine.kind !== 'dialogue_line') return null;
  const id = lastLine.payload.dialogue_id;
  const ended = log.some(
    (e) => e.kind === 'dialogue_ended' && e.payload.dialogue_id === id && e.seq > lastLine.seq,
  );
  if (ended) return null;
  const lines = log.flatMap((e) =>
    e.kind === 'dialogue_line' && e.payload.dialogue_id === id ? [e.payload] : [],
  );
  return { dialogueId: id, npcId: lastLine.payload.npc_id, lines, current: lastLine.payload };
}

/** Name to show for the speaker; an NPC that left the snapshot falls back to a plain word. */
export function speakerName(npcId: string, npcs: readonly NpcHere[] | undefined): string {
  return npcs?.find((n) => n.npc_id === npcId)?.name ?? '상대';
}

/** Choices are drawn only while the server accepts an answer; `ends` lines have none to pick. */
export function canAnswer(d: ActiveDialogue, offered: readonly ActionId[]): boolean {
  return !d.current.ends && d.current.choices.length > 0 && offered.includes('dialogue_choose');
}
