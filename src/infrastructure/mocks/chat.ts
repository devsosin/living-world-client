import { http, HttpResponse } from 'msw';
import {
  CHAT_CHANNELS,
  CHAT_KEEP,
  CHAT_REASON_MAX,
  CHAT_TEXT_MAX,
  isWritable,
  type ChatChannel,
  type ChatMessage,
  type ChatMute,
  type ChatMuteDraft,
  type ChatReport,
} from '@/domain/chat';
import type { ErrorCode } from '@/domain/actions';
import { INITIAL_CHARACTER } from './seed';

/** The mock player's character id and two other players the history is made of. */
export const MOCK_SELF = INITIAL_CHARACTER.id;
const MIRA = { character_id: 11, name: '미라' };
const TOBIN = { character_id: 12, name: '토빈' };

const AT = Date.parse('2026-12-19T09:00:00Z');

function seedMessages(): ChatMessage[] {
  const m = (
    id: number,
    channel: ChatChannel,
    sender: ChatMessage['sender'],
    text: string,
    minute: number,
  ): ChatMessage => ({ id, channel, sender, text, sent_at_ms: AT + minute * 60_000 });
  return [
    m(1, 'world_news', null, '북쪽 숲에서 늑대 무리가 목격되었다.', 0),
    m(2, 'region', MIRA, '북문 쪽 길은 지금 안전해요?', 1),
    m(3, 'region', MIRA, '늑대 소문이 있던데', 1),
    m(4, 'region', TOBIN, '아침에 지나왔는데 아직 조용했어', 3),
    m(5, 'party', TOBIN, '출발은 정오쯤 어때?', 4),
  ];
}

/** Rate limit of the real server: 5 lines per 10 s per channel. */
const RATE_LINES = 5;
const RATE_WINDOW_MS = 10_000;

const reject = (code: ErrorCode, status: number, message: string) =>
  HttpResponse.json({ status: 'rejected', code, message, state_version: 1 }, { status });

/**
 * Mock of the chat server (PR #543): channels, 200-char lines, per-channel rate limit, blocks, reports
 * and the operator's mutes. Everything is in memory; `reset()` is called between tests. The socket
 * push is not here: `receive` is what a `chat_message` frame carries (dev shortcut / tests).
 */
export class MockChat {
  messages: ChatMessage[] = seedMessages();
  blocked = new Set<number>();
  reports: ChatReport[] = [];
  mutes = new Map<number, ChatMute>();
  private nextId = 100;
  private nextReport = 1;
  private sentAt: number[] = [];
  /** Dev tools: the time source (tests pin it). */
  now = () => Date.now();

  constructor(private readonly audit: (action: string, target: string) => void) {}

  reset(): void {
    this.messages = seedMessages();
    this.blocked.clear();
    this.reports = [];
    this.mutes.clear();
    this.nextId = 100;
    this.nextReport = 1;
    this.sentAt = [];
  }

  /** Recent lines the player may see: not from blocked senders, `system` is empty. */
  history(channel: ChatChannel, limit: number): ChatMessage[] {
    if (channel === 'system') return [];
    return this.messages
      .filter(
        (m) => m.channel === channel && !(m.sender && this.blocked.has(m.sender.character_id)),
      )
      .slice(-limit);
  }

  /** A line from another player, as the server would push it (returns the frame payload). */
  receive(channel: ChatChannel, sender: NonNullable<ChatMessage['sender']>, text: string) {
    const message: ChatMessage = {
      id: this.nextId++,
      channel,
      sender,
      text,
      sent_at_ms: this.now(),
    };
    this.messages.push(message);
    return message;
  }

  /** `null` = accepted, otherwise the rejection. */
  send(channel: unknown, text: unknown): Response | ChatMessage {
    const mute = this.mutes.get(MOCK_SELF);
    if (mute && (mute.until_ms === null || mute.until_ms > this.now()))
      return reject('CHAT_MUTED', 403, `운영자가 채팅을 막았다 (${mute.reason}).`);
    if (typeof channel !== 'string' || !isWritable(channel as ChatChannel))
      return reject('CHAT_INVALID', 422, '이 채널에는 글을 쓸 수 없다.');
    const t = typeof text === 'string' ? text.trim() : '';
    if (t === '' || [...t].length > CHAT_TEXT_MAX)
      return reject('CHAT_INVALID', 422, `글은 1~${CHAT_TEXT_MAX}자다.`);
    const now = this.now();
    this.sentAt = this.sentAt.filter((at) => now - at < RATE_WINDOW_MS);
    if (this.sentAt.length >= RATE_LINES)
      return reject('CHAT_RATE_LIMITED', 429, '10초에 5건까지 보낼 수 있다.');
    this.sentAt.push(now);
    const message: ChatMessage = {
      id: this.nextId++,
      channel: channel as ChatChannel,
      sender: { character_id: MOCK_SELF, name: INITIAL_CHARACTER.name },
      text: t,
      sent_at_ms: now,
    };
    this.messages.push(message);
    this.messages = this.messages.slice(-CHAT_KEEP * CHAT_CHANNELS.length);
    return message;
  }

  report(channel: unknown, messageId: unknown, reason: unknown): Response | { report_id: number } {
    const message = this.messages.find((m) => m.id === messageId && m.channel === channel);
    const why = typeof reason === 'string' ? reason.trim() : '';
    if (!message?.sender || message.sender.character_id === MOCK_SELF)
      return reject('CHAT_INVALID', 422, '신고할 수 없는 글이다.');
    if (why === '' || [...why].length > CHAT_REASON_MAX)
      return reject('CHAT_INVALID', 422, '사유는 1~200자다.');
    const known = this.reports.find((r) => r.message.id === message.id);
    if (known) return { report_id: known.id };
    const entry: ChatReport = {
      id: this.nextReport++,
      at_ms: this.now(),
      reporter: { character_id: MOCK_SELF, account_id: 'acct-1' },
      target_character_id: message.sender.character_id,
      channel: message.channel,
      message: { id: message.id, text: message.text, sent_at_ms: message.sent_at_ms },
      reason: why,
    };
    this.reports.push(entry);
    return { report_id: entry.id };
  }

  setMute(characterId: number, draft: Partial<ChatMuteDraft>): ChatMute | null {
    const reason = draft.reason?.trim() ?? '';
    if (reason === '' || draft.duration_seconds === 0) return null;
    const now = this.now();
    const mute: ChatMute = {
      character_id: characterId,
      kind: draft.kind === 'suspend' ? 'suspend' : 'mute',
      reason,
      since_ms: now,
      until_ms: draft.duration_seconds ? now + draft.duration_seconds * 1000 : null,
      active: true,
    };
    this.mutes.set(characterId, mute);
    this.audit('chat_mute', String(characterId));
    return mute;
  }

  liftMute(characterId: number): boolean {
    this.audit('chat_unmute', String(characterId));
    return this.mutes.delete(characterId);
  }

  /** `GET /admin/chat/mutes`: `active` is recomputed, expired ones stay listed. */
  listMutes(): ChatMute[] {
    const now = this.now();
    return [...this.mutes.values()].map((m) => ({
      ...m,
      active: m.until_ms === null || m.until_ms > now,
    }));
  }
}

const asResponse = (r: Response | object) => (r instanceof Response ? r : HttpResponse.json(r));

/** `/api/worlds/:id/{chat,blocks,reports}` (player calls). */
export function createChatHandlers(chat: MockChat, paused: () => boolean = () => false) {
  const blocks = () => HttpResponse.json({ blocked: [...chat.blocked] });
  return [
    http.get('/api/worlds/:worldId/chat', ({ request }) => {
      const q = new URL(request.url).searchParams;
      const channel = q.get('channel') as ChatChannel;
      if (!CHAT_CHANNELS.includes(channel))
        return reject('CHAT_INVALID', 422, '알 수 없는 채널이다.');
      const limit = Math.min(200, Math.max(1, Number(q.get('limit') ?? 50) || 50));
      return HttpResponse.json({ channel, messages: chat.history(channel, limit) });
    }),
    http.post('/api/worlds/:worldId/chat', async ({ request }) => {
      if (paused()) return reject('WORLD_PAUSED', 422, '세계가 멈춰 있다.');
      const body = (await request.json()) as { channel?: unknown; text?: unknown };
      const sent = chat.send(body.channel, body.text);
      return sent instanceof Response ? sent : HttpResponse.json({ message: sent });
    }),
    http.get('/api/worlds/:worldId/blocks', blocks),
    http.post('/api/worlds/:worldId/blocks', async ({ request }) => {
      const body = (await request.json()) as { character_id?: unknown };
      if (typeof body.character_id !== 'number' || body.character_id === MOCK_SELF)
        return reject('CHAT_INVALID', 422, '차단할 수 없는 캐릭터다.');
      chat.blocked.add(body.character_id);
      return blocks();
    }),
    http.delete('/api/worlds/:worldId/blocks/:characterId', ({ params }) => {
      chat.blocked.delete(Number(params.characterId));
      return blocks();
    }),
    http.post('/api/worlds/:worldId/reports', async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      return asResponse(chat.report(body.channel, body.message_id, body.reason));
    }),
  ];
}

/** `/api/admin/chat/*`; `guarded` adds the admin-token check. */
export function createAdminChatHandlers(
  chat: MockChat,
  guarded: (
    answer: (request: Request) => Response | Promise<Response>,
  ) => (ctx: { request: Request }) => Response | Promise<Response>,
) {
  const err = (status: number, error: string) => HttpResponse.json({ error }, { status });
  return [
    http.get(
      '/api/admin/chat/reports',
      guarded((request) => {
        const limit = Number(new URL(request.url).searchParams.get('limit') ?? 50) || 50;
        return HttpResponse.json({ reports: [...chat.reports].reverse().slice(0, limit) });
      }),
    ),
    http.get(
      '/api/admin/chat/mutes',
      guarded(() => HttpResponse.json({ mutes: chat.listMutes() })),
    ),
    http.put('/api/admin/chat/mutes/:id', ({ request, params }) =>
      guarded(async () => {
        const mute = chat.setMute(Number(params.id), (await request.json()) as ChatMuteDraft);
        return mute ? HttpResponse.json(mute) : err(400, 'bad_reason');
      })({ request }),
    ),
    http.delete('/api/admin/chat/mutes/:id', ({ request, params }) =>
      guarded(() =>
        chat.liftMute(Number(params.id))
          ? HttpResponse.json({ character_id: Number(params.id), removed: true })
          : err(404, 'not_found'),
      )({ request }),
    ),
  ];
}
