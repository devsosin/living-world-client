import { BATTLE_ERROR_STATUS } from './battle/errors';
import type { GameSeconds, StateVersion } from './types';

/** Non-combat action ids (battle inputs: `domain/battle/input.ts`). */
export const ACTION_IDS = [
  'move_to_location',
  'cancel_move',
  'enlist_unit',
  'release_unit',
  'replace_unit',
  'set_tactic',
  'rest',
] as const;
export type ActionId = (typeof ACTION_IDS)[number];

/**
 * What the player intends. `target_id` per action:
 * `move_to_location` = location id; `enlist_unit` = pending capture's entity id (string);
 * `release_unit` = army unit's or pending capture's entity id (string);
 * `replace_unit` = pending capture's id, plus `replace_target_id` = the army unit to release;
 * `set_tactic` = `attack|balanced|retreat`; `cancel_move` and `rest` take none.
 */
export interface ActionDraft {
  action_id: ActionId;
  target_id?: string;
  /** Only `replace_unit` uses it. */
  replace_target_id?: string;
}

/** Wire request body of `POST /worlds/{id}/actions`. */
export interface ActionRequest extends ActionDraft {
  expected_state_version: StateVersion;
  idempotency_key: string;
}

/** Instant actions have null game times and `real_duration_seconds` 0. */
export interface ActionAccepted {
  action_job_id: string;
  game_start_seconds: GameSeconds | null;
  game_end_seconds: GameSeconds | null;
  /** Real seconds the action takes (not game time). */
  real_duration_seconds: number;
  state_version: StateVersion;
  available_actions: ActionId[];
}

/** JSON value is SCREAMING_SNAKE_CASE; the HTTP status is fixed per code. */
export const ERROR_STATUS = {
  STALE_STATE_VERSION: 409,
  IDEMPOTENCY_KEY_CONFLICT: 422,
  INVALID_ACTION: 422,
  NOT_ADJACENT: 422,
  ALREADY_MOVING: 422,
  NOT_MOVING: 422,
  SQUAD_FULL: 422,
  TARGET_NOT_FOUND: 404,
  ...BATTLE_ERROR_STATUS,
} as const;
export type ErrorCode = keyof typeof ERROR_STATUS;

/** Error body (`status` is the tag of the response union). */
export interface ApiErrorBody {
  code: ErrorCode;
  message: string;
  /** Latest `state_version` at rejection. */
  state_version: StateVersion;
}

export type ActionResponse =
  ({ status: 'accepted' } & ActionAccepted) | ({ status: 'rejected' } & ApiErrorBody);
