import { ApiError } from './errors';

/** The operator paused the world: the server refuses new actions and chat with this code (422). */
export const WORLD_PAUSED_CODE = 'WORLD_PAUSED';

export const isWorldPaused = (error: unknown): boolean =>
  error instanceof ApiError && error.code === WORLD_PAUSED_CODE;

/** What the player is told (the strip above the game, the chat box). */
export const WORLD_PAUSED_TEXT =
  '운영자가 세계를 잠시 멈췄다. 다시 시작될 때까지 새 행동과 채팅은 쉰다.';
