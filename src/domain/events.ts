import type { Tactic, Unit } from './army';
import type { BattleEnd, BattleStartInfo } from './battle/types';
import type { MapPoint } from './map';
import type { Encounter, Movement } from './movement';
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
  | { type: 'tactic_set'; tactic: Tactic };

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
  | { kind: 'territory_changed'; payload: TerritoryChange }
  | { kind: 'war_report'; payload: WarReport };

export type EventKind = EventBody['kind'];

/** Server-confirmed event (WebSocket). Battle frames are not events (see `domain/battle`); only start/end are. */
export type WorldEvent = {
  seq: EventSeq;
  state_version: StateVersion;
  /** Server-template narration (not AI). */
  text: string;
} & EventBody;

/** One page of past events, newest first (`GET /events`). Continue with `before_seq = next_before_seq`. */
export interface EventsPage {
  events: WorldEvent[];
  /** `null` when there is nothing older. */
  next_before_seq: EventSeq | null;
  state_version: StateVersion;
}
