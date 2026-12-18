import type { ActionId } from './actions';
import { bandPhrase, type DialogueLine, type NpcHere, type OpenDialogue } from './dialogue';
import type { WorldEvent } from './events';

/** The conversation on screen: every line so far and the newest one (the only one with choices). */
export interface ActiveDialogue {
  dialogueId: string;
  npcId: string;
  lines: DialogueLine[];
  current: DialogueLine;
  /**
   * The talk ran to its last line (`ends`, then `dialogue_ended`). The line stays readable until the
   * player closes it; closing is local, the server has nothing left to do.
   */
  finished: boolean;
  /** `seq` of the closing `dialogue_ended` (finished only), for the local dismissal. */
  endedSeq?: number;
}

export interface DialogueViewOptions {
  /**
   * `seq` of the snapshot the client started from. A finished talk that ended before it is history
   * (design/15: sessions are not persisted, nothing is open after a reconnect) and shows no panel.
   */
  sessionSeq: number;
  /** Highest `dialogue_ended` seq the player already closed. */
  dismissedSeq: number;
  /**
   * `snapshot.dialogue`: the talk the server holds open right now. When the event log has no line of it
   * (a reload that did not page back far enough), or the log's newest talk is another one, it stands in as the
   * one visible line, so the panel comes back; the log wins whenever it knows the talk.
   */
  open?: OpenDialogue | null;
}

/**
 * The open conversation, read from the confirmed event log (design/15 has no snapshot field for it).
 * Open: the newest `dialogue_line` has no later `dialogue_ended` AND the server still offers
 * `dialogue_choose` or `dialogue_end`, so a stale line in a restored log never opens a panel the
 * server would refuse. Finished: the last line had `ends` and the talk `completed` during this
 * session, not yet closed by the player. Any other end (`left`, `interrupted`) closes at once.
 */
export function activeDialogue(
  log: readonly WorldEvent[],
  offered: readonly ActionId[],
  options: DialogueViewOptions = { sessionSeq: Infinity, dismissedSeq: 0 },
): ActiveDialogue | null {
  const fromEvents = activeFromLog(log, offered, options);
  // The snapshot names the talk the server holds open: it takes over when the log shows none, or another one.
  const open = options.open;
  if (open && fromEvents?.dialogueId !== open.dialogue_id)
    return fromSnapshot(log, offered, open) ?? fromEvents;
  return fromEvents;
}

function activeFromLog(
  log: readonly WorldEvent[],
  offered: readonly ActionId[],
  options: DialogueViewOptions,
): ActiveDialogue | null {
  const lastLine = log.findLast((e) => e.kind === 'dialogue_line');
  if (!lastLine || lastLine.kind !== 'dialogue_line') return null;
  const id = lastLine.payload.dialogue_id;
  const lines = log.flatMap((e) =>
    e.kind === 'dialogue_line' && e.payload.dialogue_id === id ? [e.payload] : [],
  );
  const base = { dialogueId: id, npcId: lastLine.payload.npc_id, lines, current: lastLine.payload };
  const ended = log.find(
    (e) => e.kind === 'dialogue_ended' && e.payload.dialogue_id === id && e.seq > lastLine.seq,
  );
  if (ended) {
    const keep =
      lastLine.payload.ends === true &&
      ended.kind === 'dialogue_ended' &&
      ended.payload.outcome === 'completed' &&
      ended.seq > options.sessionSeq &&
      ended.seq > options.dismissedSeq;
    return keep ? { ...base, finished: true, endedSeq: ended.seq } : null;
  }
  if (!offered.includes('dialogue_choose') && !offered.includes('dialogue_end')) return null;
  return { ...base, finished: false };
}

/** The open talk of the snapshot, for a log that holds no line of it. Only while the server still offers an answer. */
function fromSnapshot(
  log: readonly WorldEvent[],
  offered: readonly ActionId[],
  open: OpenDialogue | null | undefined,
): ActiveDialogue | null {
  if (!open) return null;
  if (!offered.includes('dialogue_choose') && !offered.includes('dialogue_end')) return null;
  if (log.some((e) => e.kind === 'dialogue_ended' && e.payload.dialogue_id === open.dialogue_id))
    return null;
  return {
    dialogueId: open.dialogue_id,
    npcId: open.npc_id,
    lines: [open],
    current: open,
    finished: false,
  };
}

/** Name to show for the speaker; an NPC that left the snapshot falls back to a plain word. */
export function speakerName(npcId: string, npcs: readonly NpcHere[] | undefined): string {
  return npcs?.find((n) => n.npc_id === npcId)?.name ?? '상대';
}

/** Coarse phrase of how the speaker treats the character: the line's tone, else the snapshot band. Never a number. */
export function speakerBand(
  d: ActiveDialogue,
  npcs: readonly NpcHere[] | undefined,
): string | undefined {
  return bandPhrase(d.current.tone ?? npcs?.find((n) => n.npc_id === d.npcId)?.bond);
}

/** Choices are drawn only while the server accepts an answer; `ends` lines have none to pick. */
export function canAnswer(d: ActiveDialogue, offered: readonly ActionId[]): boolean {
  return (
    !d.finished &&
    !d.current.ends &&
    d.current.choices.length > 0 &&
    offered.includes('dialogue_choose')
  );
}
