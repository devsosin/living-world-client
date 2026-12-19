/**
 * Chat (design/12 "채팅", D-192 A / D-193 A; server #518, PR #543). User text is its own stream: it
 * never becomes a world event, a `state_version` bump or AI input. The server filters per receiver
 * (region, party, blocks); the client only shows what it was sent.
 */

export const CHAT_CHANNELS = ['world_news', 'region', 'party', 'system'] as const;
export type ChatChannel = (typeof CHAT_CHANNELS)[number];

/** Channels a player may write to; the others are written by the server only. */
export const WRITABLE_CHANNELS = ['region', 'party'] as const satisfies readonly ChatChannel[];
export type WritableChannel = (typeof WRITABLE_CHANNELS)[number];

export const CHANNEL_LABEL: Record<ChatChannel, string> = {
  world_news: '세계 소식',
  region: '지역',
  party: '파티',
  system: '안내',
};

/** `ui` atlas icon in front of each channel's name (the name stays as text). */
export const CHANNEL_ICON: Record<ChatChannel, string> = {
  world_news: 'icon_chat_world',
  region: 'icon_chat_region',
  party: 'icon_chat_party',
  system: 'icon_chat_system',
};

export const isWritable = (channel: ChatChannel): channel is WritableChannel =>
  (WRITABLE_CHANNELS as readonly string[]).includes(channel);

/** Server limits: 200 characters per message, report reason 1..200; the server keeps 200 per channel. */
export const CHAT_TEXT_MAX = 200;
export const CHAT_REASON_MAX = 200;
export const CHAT_KEEP = 200;

export interface ChatSender {
  character_id: number;
  name: string;
}

/** `sender: null` is a server line (world news, system); it is told apart from player text. */
export interface ChatMessage {
  id: number;
  channel: ChatChannel;
  sender: ChatSender | null;
  text: string;
  sent_at_ms: number;
}

/** `GET /chat` and the report/block answers. */
export interface ChatHistory {
  channel: ChatChannel;
  messages: ChatMessage[];
}

/** Reasons for the operator's mute (`PUT /admin/chat/mutes/{id}`). */
export type MuteKind = 'mute' | 'suspend';

/** `GET /admin/chat/reports` row. Times are Unix milliseconds. */
export interface ChatReport {
  id: number;
  at_ms: number;
  reporter: { character_id: number; account_id: string | null };
  target_character_id: number;
  channel: ChatChannel;
  message: { id: number; text: string; sent_at_ms: number };
  reason: string;
}

/** `GET /admin/chat/mutes` row; `active` is false once the period ran out (still listed until lifted). */
export interface ChatMute {
  character_id: number;
  kind: MuteKind;
  reason: string;
  since_ms: number;
  until_ms: number | null;
  active: boolean;
}

export interface ChatMuteDraft {
  kind: MuteKind;
  /** Omitted = until lifted. */
  duration_seconds?: number;
  reason: string;
}
