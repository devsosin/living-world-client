import { BATTLE_ERROR_STATUS } from './battle/errors';
import type { FormationRequest } from './formation';
import type { EquipSlot } from './items';
import type { MapPoint } from './map';
import type { BulkFilter, TrapChoice } from './places';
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
  'join_skirmish',
  'approach_nearby',
  'set_move_mode',
  'resume_move',
  // PHASE 2
  'equip_item',
  'unequip_item',
  'use_item',
  'discard_item',
  'claim_loot',
  'choose_starting_weapon',
  'choose_class',
  'advance_class',
  'investigate_sign',
  'enter_dungeon',
  'choose_room',
  'resolve_trap',
  'use_rest_room',
  'leave_dungeon',
  'buy_item',
  'sell_item',
  'sell_bulk',
  'recruit_mercenary',
  'dismiss_unit',
  'feed_unit',
  'set_formation',
  // Stats (design/33)
  'allocate_stat',
  'allocate_unit_stat',
  'promote_unit',
  'train_dummy',
  'start_training',
  'stop_training',
  // NPC dialogue (design/15, D-106 D)
  'talk_npc',
  'dialogue_choose',
  'dialogue_end',
  // Party (design/12 D-186, design/15 PHASE 4 draft)
  'party_create',
  'party_invite',
  'party_accept',
  'party_decline',
  'party_leave',
  'party_kick',
  'party_transfer',
  'party_disband',
  // Joint move (D-187; server #540)
  'party_propose_move',
  'party_ready',
  'party_split',
] as const;
export type ActionId = (typeof ACTION_IDS)[number];

/**
 * What the player intends. `target_id` per action:
 * `move_to_location` = location id; `move_to_point` uses `target` instead; `enlist_unit` = pending capture's entity id (string);
 * `release_unit` = army unit's or pending capture's entity id (string);
 * `replace_unit` = pending capture's id, plus `replace_target_id` = the army unit to release;
 * `set_tactic` = `attack|balanced|retreat`; `cancel_move` and `rest` take none.
 * `approach_nearby`: `target_id` = `nearby.entries[].id`.
 * `join_skirmish` (server #561): `target_id` = `world.wars[].event_id`; fights the attacker's squad when within `site.skirmish_range_km` of the front point and a slot is left. Refused: too far `INVALID_ACTION`, unknown war `TARGET_NOT_FOUND`, no slot `ENCOUNTER_LOCKED`.
 * `resume_move` (only with a `paused_move`) takes none.
 * PHASE 2: `equip_item` = item id + `slot`; `unequip_item` = `slot`; `use_item`/`claim_loot` = item id;
 * `discard_item`/`buy_item`/`sell_item` = item id + `count`; `sell_bulk` = `filter`;
 * `choose_starting_weapon` = item id; `choose_class`/`advance_class` = job (from `class_options`);
 * `enter_dungeon` = dungeon id; `choose_room` = room id; `resolve_trap` = `choice`;
 * `recruit_mercenary` = candidate id; `dismiss_unit` = unit id; `feed_unit` = army unit id (D-043 C).
 * `set_formation` takes `formation` (full replacement; empty `cells` clears; instant, not while in battle).
 * `talk_npc` = `npcs_here[].npc_id`; `dialogue_choose` = `dialogue_id` + `choice_id`; `dialogue_end` = `dialogue_id`
 * (server contract: the conversation id travels in `target_id`; only `choice_id` is a new field).
 * `allocate_stat` = stat id in `target_id`, always one point (no `amount`; the server refuses any other value with `INVALID_ACTION`); instant, final (no respec), refused in battle (`IN_BATTLE`) or without points (`NO_UNSPENT_POINTS`), unknown stat `TARGET_NOT_FOUND`.
 * `allocate_unit_stat` = unit id in `target_id`, stat id in `choice_id`, always one point (no `amount`); instant, final, refused in battle (`IN_BATTLE`), in a dungeon or at a capped stat (`INVALID_ACTION`), without points (`NO_UNSPENT_POINTS`), unknown unit `TARGET_NOT_FOUND`.
 * `promote_unit` = unit id in `target_id`: the unit's job moves to `job.next`; no gold (D-147: conditions); instant and final. Offered only while some unit can be promoted; refused in battle (`IN_BATTLE`), in a dungeon, at the line's end or rarity cap (`INVALID_ACTION`), below `min_level` (`LEVEL_TOO_LOW`), any other unmet condition (`PROMOTE_CONDITION_UNMET`, see `job.next.blocked_reason`), unknown unit `TARGET_NOT_FOUND`.
 * `start_training` / `stop_training` (자동 수련, design/34 C): no target, no body; both idempotent and the server ignores `expected_state_version`, so they never answer 409. `start_training` is refused with `INVALID_ACTION` (no stamina, stat capped, already gained today, moving/resting/dungeon, bow) or `IN_BATTLE`; while it runs `train_dummy` is `INVALID_ACTION`. Progress: `character.auto_training` and `training_progress` events.
 * `train_dummy` (수련) takes no target: one hit on the training dummy of a settlement, 2 stamina. Offered in `available_actions` only while standing still at a settlement with a training yard (not in battle, no bow); `ON_COOLDOWN` when hit again too soon, `INVALID_ACTION` without stamina. Whether the hit gave +1 shows only as a `stat_trained` event (the snapshot carries no training counter).
 * Party (design/15 PHASE 4; server #515): `party_create` takes none (the creator is alone in it until someone accepts; `ALREADY_IN_PARTY`);
 * `party_invite` = the invitee's character name or character id in `target_id` (no party yet: the server creates one first; leader only, `NOT_PARTY_LEADER`;
 * `PARTY_FULL` when members + live invites reach 4, `ALREADY_IN_PARTY` for the invitee, `INVALID_ACTION` for oneself or a repeated invite, unknown `TARGET_NOT_FOUND`);
 * `party_accept` / `party_decline` = the received invite's id in `target_id` (`INVITE_EXPIRED` after 60 s real time until the server's 5 s tick removes it, then `INVALID_ACTION`; `ALREADY_IN_PARTY`, `PARTY_FULL` on accept);
 * `party_leave` takes none (the leader leaving hands the party on; one member left = disbanded);
 * `party_kick` / `party_transfer` = the member's `character_ref` in `target_id` (leader only, `NOT_PARTY_LEADER`; oneself `INVALID_ACTION`, not a member `TARGET_NOT_FOUND`);
 * `party_disband` takes none (leader only).
 * Joint move (D-187; server #540): `party_propose_move` = destination in `target` + `mode` (leader only, `NOT_PARTY_LEADER`; `INVALID_ACTION` unless an online idle member stands at the leader's spot; `UNREACHABLE` etc. like a move);
 * `party_ready` = the ready check's `move_id` in `target_id` + `ready` (default true; answer again to change it before the deadline; `TARGET_NOT_FOUND` when over, `INVALID_ACTION` for a member who cannot answer);
 * `party_split` ("따로 가기") = the DEPARTED move's id (it differs from the proposed one) in `target_id`: only this character's move stops and it stays in the party (`TARGET_NOT_FOUND` when not travelling with the party; then `party_move_ended` `split`).
 * A member who toggles walk/run (`set_move_mode`) leaves the group and rolls on their own.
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
  /** `equip_item` target slot / `unequip_item` slot. */
  slot?: EquipSlot;
  /** `discard_item`, `buy_item`, `sell_item`: how many. */
  count?: number;
  /** `resolve_trap` */
  choice?: TrapChoice;
  /** `sell_bulk` */
  filter?: BulkFilter;
  /** `set_formation` (design/28) */
  formation?: FormationRequest;
  /** `party_ready`: ready (default true) or not (false) for the proposed joint move. */
  ready?: boolean;
  /** `dialogue_choose`: one of the line's `choices[].choice_id`. */
  choice_id?: string;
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
  // PHASE 2
  BAG_FULL: 422,
  /** A character other than the session's (x-character-id / ?character_id=) was addressed. */
  FORBIDDEN: 403,
  // Party (PHASE 4)
  PARTY_FULL: 422,
  ALREADY_IN_PARTY: 422,
  /** `approach_nearby` (or a fight) on an entry another player's battle holds (`NearbyEntry.engaged`). */
  ENCOUNTER_LOCKED: 422,
  INVITE_EXPIRED: 422,
  NOT_PARTY_LEADER: 403,
  ITEM_NOT_FOUND: 404,
  LEVEL_TOO_LOW: 422,
  SLOT_MISMATCH: 422,
  NOT_ENOUGH_GOLD: 422,
  /** `promote_unit`: wins, service days, line count, morale, lapse or boss fight is short (level is `LEVEL_TOO_LOW`). */
  PROMOTE_CONDITION_UNMET: 422,
  NOT_AT_SHOP: 422,
  NOT_AT_TAVERN: 422,
  /** `talk_npc` on an NPC that is not where the character stands (design/15). */
  NOT_AT_NPC: 422,
  NOTHING_TO_INVESTIGATE: 422,
  DUNGEON_COOLDOWN: 422,
  ALREADY_IN_DUNGEON: 422,
  NOT_IN_DUNGEON: 422,
  ROOM_NOT_AVAILABLE: 422,
  STARTING_WEAPON_ALREADY_CHOSEN: 422,
  SKILL_REQUIREMENT_NOT_MET: 422,
  CLASS_REQUIREMENT_NOT_MET: 422,
  // Stats (design/33)
  /** `allocate_stat` while in a battle. */
  IN_BATTLE: 422,
  /** `allocate_stat` with no points left. */
  NO_UNSPENT_POINTS: 422,
  // Accounts (server docs/accounts.md)
  /** Missing, wrong, expired or logged-out session token; also a wrong recovery code. */
  UNAUTHENTICATED: 401,
  /** Too many guest/recover attempts from one address. */
  RATE_LIMITED: 429,
  /** `POST /characters` while sign-up is closed. */
  SIGNUP_CLOSED: 422,
  /** `POST /characters` while the world is at `WORLD_MAX_PLAYERS`. */
  WORLD_FULL: 422,
  // Chat (design/12; server PR #543)
  CHAT_RATE_LIMITED: 429,
  /** The operator muted or suspended the sender; the message names the kind, minutes left and reason. */
  CHAT_MUTED: 403,
  CHAT_INVALID: 422,
  /** The operator paused the world: new actions and chat are refused until it resumes (reads still work). */
  WORLD_PAUSED: 422,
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
