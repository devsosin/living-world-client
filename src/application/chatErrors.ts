import { ApiError } from './errors';
import { isWorldPaused, WORLD_PAUSED_TEXT } from './worldPause';

/** How a failed chat call is told to the player. The server's own message is used where it carries details. */
export interface ChatNotice {
  /** `muted`: the sender stays shut until the operator lifts it, so the box is disabled. */
  kind: 'muted' | 'paused' | 'rate' | 'invalid' | 'other';
  text: string;
}

export function chatNotice(error: unknown): ChatNotice {
  if (error instanceof ApiError) {
    if (error.code === 'CHAT_MUTED') return { kind: 'muted', text: error.message };
    if (isWorldPaused(error)) return { kind: 'paused', text: WORLD_PAUSED_TEXT };
    if (error.code === 'CHAT_RATE_LIMITED' || error.status === 429)
      return { kind: 'rate', text: '글이 너무 빠르다. 잠시 뒤에 다시 보낸다.' };
    if (error.code === 'CHAT_INVALID') return { kind: 'invalid', text: error.message };
  }
  return { kind: 'other', text: '보내지 못했다. 잠시 뒤 다시 시도한다.' };
}
