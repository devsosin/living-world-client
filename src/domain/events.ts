import type { Tactic, Unit } from './army';
import type { ItemStack, Job, Stamina } from './character';
import type { EquipSlot, WeaponType } from './items';
import type { DiscoveredPlace, DungeonRoom, DungeonSummary, Trail } from './places';
import type { BattleEnd, BattleStartInfo } from './battle/types';
import type { MapPoint } from './map';
import type { QuestView } from './quest';
import type {
  ClassOfferAvailable,
  ClassOfferWithdrawn,
  AffinityBand,
  DialogueEnded,
  DialogueLine,
} from './dialogue';
import type { EventStaging } from './ai';
import type { Bearing } from './nearby';
import type { Party, PartyInvite, PartyInviteEnd, PartyMove, PartyMoveEnd } from './party';
import type { SpecialAction } from './specialActions';
import type { Stats } from './stats';
import type { MoveMode, MoveSwitch } from './path';
import type { Encounter, Movement } from './movement';
import type { PausedMove, RestEndReason, RestPlace } from './rest';
import type { Incident, IncidentOutcome, TerritoryChange, WarReport } from './world';
import type { EntityId, EventSeq, LocationId, StateVersion } from './types';

/** Why a `state_changed` event happened; tagged on `type`. */
export type StateChangeCause =
  | { type: 'rested'; hp: number; mp: number }
  | { type: 'unit_released'; unit_id: EntityId }
  /** Captured but the army was full: waiting in `pending_tamed`. */
  | { type: 'tamed_pending'; unit_id: EntityId }
  /** A 4th waiting capture pushed out the oldest one (not a manual release). */
  | { type: 'pending_auto_released'; unit_id: EntityId }
  | { type: 'tactic_set'; tactic: Tactic }
  /** `set_formation` accepted; `cells` = stored cell count (the client reads the snapshot, not this). */
  | { type: 'formation_set'; cells?: number };

/** `noticed` · `approached` · `ambush` (unknown values possible). */
export type EncounterSource = string;

/**
 * Travel narration (server template, never AI): bumps `seq` but not `state_version`. `trigger`
 * (`terrain_change`, `time_of_day`, `landmark_passed`, `progress`, `sign_ahead`, `traveller_seen`, …)
 * only classifies it; unknown triggers are shown by their `text`.
 */
export interface Narration {
  trigger: string;
  text: string;
  terrain?: string;
  location_id?: LocationId;
  remaining_km?: number;
  variant?: string;
}

/** One line of the "자리를 비운 동안" summary. Unknown `kind` values are shown by their `text`. */
export interface CatchUpHighlight {
  kind: string;
  text: string;
  /** 0–100; the server sorts desc and sends at most 5. */
  importance: number;
  /** The log event it came from, when there is one. */
  seq?: EventSeq;
}

/** What happened while the player was away (server-built; bumps `seq`, not `state_version`). */
export interface CatchUp {
  /** `restart` | `reconnect`; unknown values possible. */
  reason: string;
  away_game_seconds: number;
  from_seq: EventSeq;
  highlights: CatchUpHighlight[];
  /** Important events that did not fit in `highlights`. */
  omitted?: number;
}

/** `player` (the toggle) or `stamina_depleted` (auto walk); unknown values possible. */
export type ModeChangeReason = string;

/** Server-confirmed mode change of a move in progress (`arrives_at_seconds` is re-computed). */
export interface ModeChange {
  mode: MoveMode;
  reason: ModeChangeReason;
  arrives_at_seconds: number;
  stamina?: Stamina;
  mode_switch?: MoveSwitch;
}

/** What a faction chief did; `action` is `scout` | `attack` | `supply` | `negotiate` (unknown values possible). */
export interface ChiefAction {
  faction: string;
  action: string;
  region?: string;
}

/** `kind` + `payload` adjacent tag, as the server serializes it. */
export type EventBody =
  | { kind: 'move_started'; payload: Movement }
  | { kind: 'move_completed'; payload: { location?: LocationId; point?: MapPoint } }
  /** `point`: where a point move stopped (`position` is the node/route form, unused here). */
  | {
      kind: 'move_cancelled';
      payload: { returned_to?: LocationId; position?: unknown; point?: MapPoint };
    }
  | {
      kind: 'encounter_started';
      payload: {
        encounter: Encounter;
        position?: unknown;
        point?: MapPoint;
        /** How it began: `noticed` (they saw us first), `approached` …; unknown values possible. */
        source?: EncounterSource;
        /** PHASE 2: the dungeon room behind it (`source: dungeon`). */
        dungeon_room?: string;
        /** The nearby roamer behind it (`rm_<n>`). */
        roamer_id?: string;
      };
    }
  | { kind: 'unit_enlisted'; payload: { unit: Unit } }
  | { kind: 'state_changed'; payload: { cause: StateChangeCause } }
  | { kind: 'battle_started'; payload: BattleStartInfo }
  | { kind: 'battle_ended'; payload: BattleEnd }
  | { kind: 'world_event_started'; payload: { event: Incident } }
  | { kind: 'world_event_updated'; payload: { event: Incident } }
  | { kind: 'world_event_resolved'; payload: { event: Incident; outcome: IncidentOutcome } }
  | { kind: 'narration'; payload: Narration }
  /** AI text arrived late for an already broadcast event (server D-119/#338). Applied to the log, never shown as a line. */
  | { kind: 'staging_updated'; payload: { event_seq: EventSeq; staging: EventStaging } }
  | { kind: 'catch_up_completed'; payload: CatchUp }
  | { kind: 'territory_changed'; payload: TerritoryChange }
  | { kind: 'war_report'; payload: WarReport }
  | { kind: 'move_mode_changed'; payload: ModeChange }
  | { kind: 'chief_action'; payload: ChiefAction }
  | {
      kind: 'rest_started';
      payload: {
        place: RestPlace;
        started_at_seconds: number;
        full_at_seconds: number;
        hp: number;
        mp: number;
      };
    }
  | { kind: 'rest_ended'; payload: { reason: RestEndReason; hp: number; mp: number } }
  /** A move stopped after a battle; the snapshot's `paused_move` without `mode`. */
  | { kind: 'move_paused'; payload: Omit<PausedMove, 'mode'> }
  // PHASE 2 (server PR #157). Every payload field the client does not read stays optional.
  | { kind: 'item_gained'; payload: { item: string; count: number; source?: string } }
  | {
      kind: 'key_item_removed';
      payload: { item: string; count: number; source?: 'quest_end' | string };
    }
  | { kind: 'loot_pending'; payload: { item: string; count: number } }
  | { kind: 'loot_discarded'; payload: { item: string; count: number } }
  | {
      kind: 'equipment_changed';
      payload: { slot: EquipSlot; from: string | null; to: string | null };
    }
  | { kind: 'item_used'; payload: { item: string; hp?: number; mp?: number } }
  | { kind: 'skill_discovered'; payload: { skill: string } }
  // Skill discovery and learning (D-068, D-080): seen on an enemy, then learned once a hidden condition is met.
  | { kind: 'skill_seen'; payload: { skill: string; source: 'enemy' | string } }
  | { kind: 'skill_learned'; payload: { skill: string } }
  | { kind: 'skill_mastery_up'; payload: { skill: string; level: number } }
  | { kind: 'weapon_proficiency_up'; payload: { weapon_type: WeaponType; level: number } }
  | { kind: 'starting_weapon_chosen'; payload: { weapon: string } }
  | { kind: 'class_chosen'; payload: { to: Job } }
  | { kind: 'class_advanced'; payload: { from: Job; to: Job } }
  // NPC dialogue and class offers (design/15; server SRV-171)
  | { kind: 'dialogue_line'; payload: DialogueLine }
  | { kind: 'dialogue_ended'; payload: DialogueEnded }
  /** An NPC's coarse band toward the character changed (design/35 D-155 B): the new band id only, no value. */
  | { kind: 'npc_bond_changed'; payload: { npc_id: string; band: AffinityBand } }
  /** A training window closed (design/35 D-153 A): the level passed the stage's range. Earned hidden score stays. */
  | { kind: 'training_window_closed'; payload: { stage_id: string; reason: 'level' | string } }
  // Quests (server SRV-178): title, goal and reward are the server's template
  | { kind: 'quest_accepted'; payload: Pick<QuestView, 'quest_id' | 'title' | 'npc_id' | 'goal'> }
  | { kind: 'quest_progressed'; payload: Pick<QuestView, 'quest_id' | 'progress' | 'goal'> }
  | {
      kind: 'quest_completed';
      payload: { quest_id: string; title: string; reward_gold: number; reward_items?: ItemStack[] };
    }
  | { kind: 'class_offer_available'; payload: ClassOfferAvailable }
  | { kind: 'class_offer_withdrawn'; payload: ClassOfferWithdrawn }
  /** An NPC's task was accepted through a dialogue choice (e.g. `gate_patrol` for the gate captain); state-changing. */
  | { kind: 'npc_event_completed'; payload: { event_id: string; npc_id: string } }
  | { kind: 'trail_progressed'; payload: Trail }
  /** Automatic discovery hint: step 1 = vague feeling, step 2 = bearing (design/29 6.6). Narration only, no state change. */
  | { kind: 'exploration_hint'; payload: { step: number; bearing?: Bearing; text: string } }
  | { kind: 'special_action_offered'; payload: { action: SpecialAction } }
  | { kind: 'place_discovered'; payload: { place: DiscoveredPlace } }
  | { kind: 'dungeon_entered'; payload: { dungeon_id: string; name: string } }
  | { kind: 'dungeon_room_entered'; payload: { room: DungeonRoom } }
  | { kind: 'dungeon_room_resolved'; payload: { room: string; result: string } }
  | {
      kind: 'dungeon_cleared';
      payload: { dungeon_id: string; rewards: ItemStack[]; summary?: DungeonSummary };
    }
  | { kind: 'dungeon_failed'; payload: { dungeon_id: string; summary?: DungeonSummary } }
  | { kind: 'dungeon_left'; payload: { dungeon_id: string } }
  | {
      kind: 'shop_traded';
      payload: { kind: string; item?: string; count?: number; gold_change: number };
    }
  | {
      kind: 'upkeep_settled';
      payload: { wage_paid: number; food_used: number; unpaid: number[]; starving: number[] };
    }
  | {
      kind: 'unit_morale_changed';
      payload: { unit_id: EntityId; morale: number; delta: number; reason: string };
    }
  /** 통솔 moved to another coarse tier, up or down (design/34 H-2); the wording is the server's `text`. */
  | { kind: 'leadership_tier_changed'; payload: { tier: number; previous?: number } }
  | { kind: 'unit_deserted'; payload: { unit_id: EntityId; name: string } }
  | { kind: 'unit_recruited'; payload: { unit: Unit; signing_fee: number } }
  | { kind: 'unit_dismissed'; payload: { unit_id: EntityId } }
  /** A unit moved up its job line (design/33 D-139); `changes` lists the attributes that moved. */
  | {
      kind: 'unit_promoted';
      payload: {
        unit_id: EntityId;
        from_job: string;
        to_job: string;
        gold_spent: number;
        changes: { id: string; before: number; after: number }[];
      };
    }
  // Tamed-monster growth (server PR #183, design/26).
  | {
      kind: 'unit_xp_gained';
      /** `capped`: the unit is at its level cap and got nothing (`amount` 0). */
      payload: { unit_id: EntityId; amount: number; xp: number; level: number; capped: boolean };
    }
  | {
      kind: 'unit_level_up';
      payload: {
        unit_id: EntityId;
        from: number;
        to: number;
        /** The unit's stats after the level up. */
        stats: Stats;
        new_skills?: string[];
      };
    }
  | { kind: 'unit_skill_unlocked'; payload: { unit_id: EntityId; skill: string } }
  | {
      kind: 'bond_changed';
      payload: { unit_id: EntityId; delta: number; bond: number; reason: BondReason };
    }
  // Stats (design/33). There is no `stats_migrated`: old characters are reset (D-140).
  /** Level ups gave `points`; several levels at once are one event. `unspent_points` is the new total. */
  | { kind: 'stat_points_gained'; payload: { points: number; unspent_points: number } }
  /** One point went into `stat` (final). `changes` lists the attributes that moved (before → after). */
  | {
      kind: 'stat_allocated';
      payload: {
        stat: string;
        unspent_points: number;
        changes: { id: string; before: number; after: number }[];
      };
    }
  /** Training (수련) gave `stat` +1; `total` is the stat's new total, `changes` as in `stat_allocated`. */
  | {
      kind: 'stat_trained';
      payload: {
        stat: string;
        total: number;
        changes: { id: string; before: number; after: number }[];
      };
    }
  /** 자동 수련 summary: on start and on stop (`stopped` set); it carries no counts */
  | {
      kind: 'training_progress';
      payload: { kind: string; gained: string[]; stopped?: string };
    }
  /** The hidden 단련 score moved to another coarse phrase: one line, the wording is the server's `text` (design/35). */
  | { kind: 'training_hint'; payload: { phrase_id?: string } }
  /** A passive (단련: walking, toughness) reached `level`. Weapon mastery has its own `weapon_proficiency_up`. */
  | { kind: 'passive_level_up'; payload: { passive: string; level: number } }
  /** One point went into a unit's `stat` (final); `changes` as in `stat_allocated`, `unspent_points` is the unit's new total. */
  | {
      kind: 'unit_stat_allocated';
      payload: {
        unit_id: EntityId;
        stat: string;
        unspent_points: number;
        changes: { id: string; before: number; after: number }[];
      };
    }
  // Party (design/15 PHASE 4 draft; server #515). The snapshot is the truth; these only log and trigger the refetch.
  /** Members, roles or presence changed; `party: null` = this character is in no party any more. */
  | { kind: 'party_updated'; payload: { party: Party | null } }
  | { kind: 'party_invite_received'; payload: { invite: PartyInvite } }
  | { kind: 'party_invite_ended'; payload: { invite_id: number; reason: PartyInviteEnd } }
  // Joint move (D-187)
  | { kind: 'party_move_proposed'; payload: { move: PartyMove } }
  | { kind: 'party_move_ready'; payload: { move_id: string; member: number; ready: boolean } }
  | { kind: 'party_move_departed'; payload: { move: PartyMove; stayed: number[] } }
  | { kind: 'party_move_ended'; payload: { move_id: string; reason: PartyMoveEnd } };

/** Why a bond changed: `battle_won`, `downed`, `feed_action`, … (unknown values possible). */
export type BondReason = string;

export type EventKind = EventBody['kind'];

/** Server-confirmed event (WebSocket). Battle frames are not events (see `domain/battle`); only start/end are. */
export type WorldEvent = {
  seq: EventSeq;
  state_version: StateVersion;
  /** Server-template narration (not AI). */
  text: string;
  /** PHASE 3 staged text (`staging`, template or AI; was `narration` before server #334) beside `text`; facts stay in `payload`. */
  staging?: EventStaging;
} & EventBody;

/** One page of past events, newest first (`GET /events`). Continue with `before_seq = next_before_seq`. */
export interface EventsPage {
  events: WorldEvent[];
  /** `null` when there is nothing older. */
  next_before_seq: EventSeq | null;
  state_version: StateVersion;
}
