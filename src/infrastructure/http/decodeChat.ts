import {
  CHAT_CHANNELS,
  type ChatChannel,
  type ChatHistory,
  type ChatMessage,
  type ChatMute,
  type ChatReport,
} from '@/domain/chat';
import { isObject, need } from './decode';

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isChannel = (v: unknown): v is ChatChannel =>
  isStr(v) && (CHAT_CHANNELS as readonly string[]).includes(v);

/** One chat line (HTTP body or `chat_message` frame payload); null when malformed so a bad frame is dropped. */
export function decodeChatMessage(v: unknown): ChatMessage | null {
  if (
    !isObject(v) ||
    !isNum(v.id) ||
    !isChannel(v.channel) ||
    !isStr(v.text) ||
    !isNum(v.sent_at_ms)
  )
    return null;
  const s = v.sender;
  if (s === null)
    return { id: v.id, channel: v.channel, sender: null, text: v.text, sent_at_ms: v.sent_at_ms };
  if (!isObject(s) || !isNum(s.character_id) || !isStr(s.name)) return null;
  return {
    id: v.id,
    channel: v.channel,
    sender: { character_id: s.character_id, name: s.name },
    text: v.text,
    sent_at_ms: v.sent_at_ms,
  };
}

function need1(v: unknown, what: string): ChatMessage {
  const m = decodeChatMessage(v);
  need(m !== null, what);
  return m;
}

/** `POST /chat`: `{ message }`. */
export function decodeChatSent(body: unknown): ChatMessage {
  need(isObject(body), 'chat send');
  return need1(body.message, 'chat send.message');
}

/** `GET /chat`: `{ channel, messages[] }`, oldest first. */
export function decodeChatHistory(body: unknown): ChatHistory {
  need(isObject(body) && isChannel(body.channel) && Array.isArray(body.messages), 'chat history');
  return {
    channel: body.channel,
    messages: body.messages.map((m) => need1(m, 'chat history.messages[]')),
  };
}

/** `GET|POST|DELETE /blocks`: `{ blocked: [character_id] }`. */
export function decodeBlocked(body: unknown): number[] {
  need(isObject(body) && Array.isArray(body.blocked) && body.blocked.every(isNum), 'blocks');
  return body.blocked as number[];
}

/** `POST /reports`: `{ report_id }`. */
export function decodeReportId(body: unknown): number {
  need(isObject(body) && isNum(body.report_id), 'report_id');
  return body.report_id;
}

function decodeReport(r: unknown): ChatReport {
  need(
    isObject(r) &&
      isNum(r.id) &&
      isNum(r.at_ms) &&
      isObject(r.reporter) &&
      isNum(r.reporter.character_id) &&
      (r.reporter.account_id === null || isStr(r.reporter.account_id)) &&
      isNum(r.target_character_id) &&
      isChannel(r.channel) &&
      isObject(r.message) &&
      isNum(r.message.id) &&
      isStr(r.message.text) &&
      isNum(r.message.sent_at_ms) &&
      isStr(r.reason),
    'chat report',
  );
  return r as unknown as ChatReport;
}

/** `GET /admin/chat/reports`, newest first. */
export function decodeChatReports(body: unknown): ChatReport[] {
  need(isObject(body) && Array.isArray(body.reports), 'chat reports');
  return body.reports.map(decodeReport);
}

export function decodeChatMute(m: unknown): ChatMute {
  need(
    isObject(m) &&
      isNum(m.character_id) &&
      (m.kind === 'mute' || m.kind === 'suspend') &&
      isStr(m.reason) &&
      isNum(m.since_ms) &&
      (m.until_ms === null || isNum(m.until_ms)) &&
      typeof m.active === 'boolean',
    'chat mute',
  );
  return m as unknown as ChatMute;
}

/** `GET /admin/chat/mutes`. */
export function decodeChatMutes(body: unknown): ChatMute[] {
  need(isObject(body) && Array.isArray(body.mutes), 'chat mutes');
  return body.mutes.map(decodeChatMute);
}
