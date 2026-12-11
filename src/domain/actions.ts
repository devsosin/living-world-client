import type { StateVersion } from './types';

/** Non-combat action ids (combat inputs are added in client#8). */
export const ACTION_IDS = ['inspect_map', 'move_to_location', 'cancel_move', 'join_squad'] as const;
export type ActionId = (typeof ACTION_IDS)[number];

/** What the player intends. The server validates and decides. */
export interface ActionDraft {
  action_id: ActionId;
  target_id?: string;
}

/** Wire request body of `POST /worlds/{id}/actions`. */
export interface ActionRequest extends ActionDraft {
  expected_state_version: StateVersion;
  idempotency_key: string;
}

export interface ActionAccepted {
  status: 'accepted';
  action_job_id: string;
  /** Null for instant actions. */
  game_start_s: number | null;
  game_end_s: number | null;
  real_duration_seconds: number;
  state_version: StateVersion;
  available_actions: ActionId[];
}

export type ActionErrorCode =
  | 'STALE_STATE_VERSION'
  | 'IDEMPOTENCY_KEY_CONFLICT'
  | 'TARGET_NOT_FOUND'
  | 'INVALID_ACTION'
  | 'NOT_ADJACENT'
  | 'ALREADY_MOVING'
  | 'NOT_MOVING'
  | 'SQUAD_FULL';

/** Body of a rejected action (HTTP 409 / 422 / 404). */
export interface ActionRejected {
  status: 'rejected';
  /** Open string: unknown codes from a newer server must not break the client. */
  code: ActionErrorCode | (string & {});
  message: string;
  state_version: StateVersion;
}
