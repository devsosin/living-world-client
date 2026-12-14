import { BATTLE_ERROR_STATUS } from './battle/errors';
import type { MapPoint } from './map';
import type { MoveMode, PathView } from './path';
import type { ContributionKind } from './world';
import type { GameSeconds, StateVersion } from './types';

/** Non-combat action ids (battle inputs: `domain/battle/input.ts`). */
export const ACTION_IDS = [
  'move_to_location',
  'move_to_point',
  'cancel_move',
  'enlist_unit',
  'release_unit',
  'replace_unit',
  'set_tactic',
  'rest',
  'contribute_event',
  'approach_nearby',
  'set_move_mode',
  'resume_move',
] as const;
export type ActionId = (typeof ACTION_IDS)[number];

/**
 * What the player intends. `target_id` per action:
 * `move_to_location` = location id; `move_to_point` uses `target` instead; `enlist_unit` = pending capture's entity id (string);
 * `release_unit` = army unit's or pending capture's entity id (string);
 * `replace_unit` = pending capture's id, plus `replace_target_id` = the army unit to release;
 * `set_tactic` = `attack|balanced|retreat`; `cancel_move` and `rest` take none.
 * `approach_nearby`: `target_id` = `nearby.entries[].id`.
 * `resume_move` (only with a `paused_move`) takes none.
 * `set_move_mode` (only while moving): `mode` = the mode to switch to; it takes no target.
 */
export interface ActionDraft {
  action_id: ActionId;
  /** `move_to_point` destination (0..100 map coordinates). */
  target?: MapPoint;
  /** Travel mode: of a move (`move_to_point`, `move_to_location`, `approach_nearby`) or the `set_move_mode` target; absent means `walk`. */
  mode?: MoveMode;
  target_id?: string;
  /** Only `replace_unit` uses it. */
  replace_target_id?: string;
  /** `contribute_event`: `target_id` is the event id. */
  kind?: ContributionKind;
  amount?: number;
  /** `move_to_location` / `move_to_point`: keep going after a won battle; the server defaults to true, so only `false` is sent. */
  continue_after_battle?: boolean;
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
  /** No way to the point (water, enclosed); also the path preview's rejection. */
  UNREACHABLE: 422,
  ALREADY_MOVING: 422,
  NOT_MOVING: 422,
  SQUAD_FULL: 422,
  TARGET_NOT_FOUND: 404,
  /** `contribute_event` on an event that is not `active`. */
  EVENT_NOT_ACTIVE: 422,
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

/** `GET /worlds/{id}/path_preview?x=&y=`: read-only; 422 + `UNREACHABLE` when there is no way. */
export type PathPreviewResponse =
  | { status: 'ok'; path: PathView; state_version: StateVersion }
  | ({ status: 'rejected' } & ApiErrorBody);

export type ActionResponse =
  ({ status: 'accepted' } & ActionAccepted) | ({ status: 'rejected' } & ApiErrorBody);
