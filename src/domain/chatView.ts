import { CHAT_KEEP, CHAT_TEXT_MAX, type ChatMessage } from './chat';

/**
 * Appends a received line to a channel list (oldest first): a line already there (same id, e.g. the
 * answer to our own send and a replay) is dropped, and only the newest `keep` lines stay. Returns the
 * same array when nothing changed so subscribers do not re-render.
 */
export function appendChat(
  list: readonly ChatMessage[],
  message: ChatMessage,
  keep = CHAT_KEEP,
): readonly ChatMessage[] {
  if (list.some((m) => m.id === message.id)) return list;
  const next = [...list, message];
  return next.length > keep ? next.slice(next.length - keep) : next;
}

/** The same sender, same minute, as the line above: the name is not repeated. */
export function sameRun(prev: ChatMessage | undefined, m: ChatMessage): boolean {
  return (
    prev !== undefined &&
    prev.sender !== null &&
    m.sender !== null &&
    prev.sender.character_id === m.sender.character_id &&
    m.sent_at_ms - prev.sent_at_ms < 60_000
  );
}

/** What the send box accepts: trimmed, 1..200 characters (the server decides; this only saves a trip). */
export function sendable(text: string): boolean {
  const t = text.trim();
  return t.length > 0 && [...t].length <= CHAT_TEXT_MAX;
}

/** Count shown on the tab: `99+` past 99. Empty string when there is nothing unread. */
export function unreadLabel(count: number): string {
  return count <= 0 ? '' : count > 99 ? '99+' : String(count);
}

/** Wall-clock `HH:MM` in the player's locale; display only. */
export function chatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
}
