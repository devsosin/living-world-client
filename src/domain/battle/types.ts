import type { EntityId, SpeciesId } from '../types';
import type { BattleActionCandidate } from './candidates';
import type { Variant } from '../variant';

/**
 * Battle contract, mirroring the server's `protocol::battle` crate (server PR #24/#25,
 * fixtures in `crates/protocol/fixtures/battle/`). Battle frames carry no `seq`/`state_version`.
 */

export type BattleId = number;
export type Tick = number;
/** `[x, y]` in battle-map units. */
export type Vec2 = readonly [number, number];

export type BattleSide = 'allied' | 'hostile';

/** Static per-unit info; sent once in the start info / snapshot, never in frames. */
export interface BattleUnitInfo {
  id: EntityId;
  side: BattleSide;
  is_player: boolean;
  /**
   * Joint battle (D-188): the player character this allied unit belongs to (a character id; the
   * player body and its army units alike). Omitted in a one-player fight and on enemies: then
   * every allied unit is the viewer's own.
   */
  owner?: EntityId;
  max_hp: number;
  max_mp: number;
  /** Attack range in battle-map units (melee 1.5, staff/magic 3.0, bow/scout 5.0); older servers and saves omit it (1.5). */
  attack_range?: number;
  /** Look hints (server `UnitAppearance`); the server sends no display name. Older servers omit it. */
  appearance?: UnitAppearance;
  /** Tamed ally's level. */
  level?: number;
  /** Tamed ally's unlocked signature skills. */
  skills?: { id: string }[];
  /** Individual variant (D-045 B), enemies included; frames never carry it, so keep it from the start info. */
  variant?: Variant | null;
}

/** What a unit looks like: monster species, player job/weapon, or a mercenary flag. */
export interface UnitAppearance {
  species?: SpeciesId;
  job?: string;
  weapon_type?: string;
  mercenary?: boolean;
}

/** `battle_started` event payload and `battle_snapshot.start`. */
export interface BattleStartInfo {
  battle_id: BattleId;
  map: { width: number; height: number };
  /** Server tick period; the view interpolates between two frames over this time. */
  tick_ms: number;
  max_ticks: number;
  /** Width of the flee band along the map edge (D-134); absent: the client's `FLEE_ZONE_WIDTH` (1.5). */
  flee_zone_width?: number;
  units: BattleUnitInfo[];
  /** Where the fight takes place (server issue #218); omitted when the server does not know. */
  setting?: {
    terrain?: string;
    /** Border-war skirmish (`join_skirmish`, server #561): key of its painted field (e.g. `gray_gorge_front`). */
    front?: string;
  };
  /** Place of the fight (its text already says "장소: 지역 (x, y)"); optional. */
  place?: BattlePlace;
}

/** Range assumed when the server sends no `attack_range` (melee). */
export const DEFAULT_ATTACK_RANGE = 1.5;

/** A unit's attack range in map units, with the melee default for a missing or invalid value. */
export const attackRangeOf = (u: { attack_range?: number }): number =>
  typeof u.attack_range === 'number' && Number.isFinite(u.attack_range) && u.attack_range > 0
    ? u.attack_range
    : DEFAULT_ATTACK_RANGE;

export const UNIT_STATES = [
  'idle',
  'moving',
  'attacking',
  'casting',
  'defeated',
  'fleeing',
  /** Left the battle through the edge (HP kept); in the compact delta it is code 6. */
  'withdrawn',
] as const;
export type UnitState = (typeof UNIT_STATES)[number];

/** True for a state this client knows; a newer server may send others. */
export const isUnitState = (v: unknown): v is UnitState => UNIT_STATES.includes(v as UnitState);

/** Remaining cooldown of one skill; only skills on cooldown are listed. */
export interface Cooldown {
  skill: string;
  ticks: number;
}

/** A unit's state at the end of a tick. */
export interface FrameUnit {
  id: EntityId;
  pos: Vec2;
  hp: number;
  mp: number;
  /** Omitted on the wire when empty; the decoder fills `[]`. */
  cd: Cooldown[];
  state: UnitState;
  /** The server is playing this member's unit (joint battle); omitted on the wire when off. */
  autopilot?: boolean;
}

/** What happened this tick, tagged on `type`. */
export type FrameEvent =
  | {
      type: 'attacked';
      attacker: EntityId;
      target: EntityId;
      hit: boolean;
      damage: number;
      /** A critical hit (D-045 B trait effect); omitted when not. */
      critical?: boolean;
      target_hp: number;
    }
  | { type: 'defeated'; unit: EntityId }
  /** Healing the server confirmed: `amount` is the HP actually gained (capped at max), `target_hp` the HP after. */
  | { type: 'healed'; unit: EntityId; target: EntityId; amount: number; target_hp: number }
  /** `damage`: what the skill dealt to `target` (floating number); absent when it dealt none. */
  | { type: 'skill_used'; unit: EntityId; skill: string; target?: EntityId; damage?: number }
  /** A tamed monster's signature skill fired by itself (D-044 B); not a player command. */
  | {
      type: 'unit_skill_used';
      unit: EntityId;
      skill: string;
      target?: EntityId;
      tick: Tick;
      damage?: number;
    }
  | { type: 'tame_attempted'; unit: EntityId; target: EntityId; success: boolean };

export interface BattleFrame {
  battle_id: BattleId;
  tick: Tick;
  units: FrameUnit[];
  /** Omitted on the wire when empty; the decoder fills `[]`. */
  events: FrameEvent[];
  /** What the player can do now, per the server; omitted when the server sends none. */
  available_actions?: BattleActionCandidate[];
}

/**
 * One changed unit in a `battle_delta`: `[slot, x*100, y*100, hp, mp, state]`. `slot` is the index in
 * `battle_started.units`; `state` is the index in `UNIT_STATES`.
 */
export type DeltaUnit = readonly [
  slot: number,
  x: number,
  y: number,
  hp: number,
  mp: number,
  state: number,
];

/**
 * The compact tick (server `protocol::battle::delta`, SRV-158): only units whose position, HP, MP or
 * state changed, plus cooldown changes (`[slot, cooldowns]`, empty = ready again) and the same events as
 * a frame. No `available_actions`. Applied onto the previous frame by `applyDelta`.
 */
export interface BattleDelta {
  battle_id: BattleId;
  tick: Tick;
  /** Omitted on the wire when empty; the decoder fills `[]`. */
  units: DeltaUnit[];
  cd: (readonly [slot: number, cooldowns: Cooldown[]])[];
  events: FrameEvent[];
}

/** WebSocket battle messages, tagged on `kind`. Not replayed after a reconnect. */
export type BattleMessage =
  | ({ kind: 'battle_frame' } & BattleFrame)
  | ({ kind: 'battle_delta' } & BattleDelta)
  | { kind: 'battle_snapshot'; start: BattleStartInfo; frame: BattleFrame };

export type BattleResult =
  | {
      type: 'victory';
      /** Total, already including `boss_experience`. */
      experience: number;
      /** Part of `experience` from a dungeon boss kill (server omits it when 0). */
      boss_experience?: number;
      gold: number;
      drops: string[];
    }
  | {
      type: 'defeat';
      hp_recovery_ratio: number;
      experience_loss_ratio: number;
      injured_units: EntityId[];
    }
  | { type: 'fled' }
  | { type: 'draw' };

/** A monster tamed in this battle (server PR #26). It left the battle when tamed. */
export interface TamedInfo {
  /** The tamed monster's battle unit id. */
  id: EntityId;
  species?: SpeciesId;
  /** HP at capture. */
  hp: number;
  max_hp: number;
  /** The captured individual's variant; absent for an ordinary one. */
  variant?: Variant | null;
}

/** Where a battle happened: map point and, when known, the region name. */
export interface BattlePlace {
  x: number;
  y: number;
  region?: string;
}

/** `battle_ended` event payload. */
export interface BattleEnd {
  battle_id: BattleId;
  tick: Tick;
  result: BattleResult;
  /**
   * Monsters tamed in this battle; kept even when the result is not a victory. Omitted on the
   * wire when empty; the decoder fills `[]`. Taming the last hostile ends the battle as a
   * victory with no bounty from it.
   */
  tamed: TamedInfo[];
  place?: BattlePlace;
  /** The server stored a replay record for this battle (design/31); only present when true. */
  replay_available?: true;
  /** Joint battle only (D-189): how the reward was split and each member's contribution; omitted in a one-player fight. */
  party?: PartyEnd;
}

/** `battle_ended.party`: shown to every member; `my_reward` is the receiving character's own share. */
export interface PartyEnd {
  /** Heads counted when the experience was split: members and their fielded tamed monsters. */
  sharers: number;
  /** One entry per member, in the order they entered the battle. */
  contributions: PartyContribution[];
  /** What this character actually received; absent when the fight was not won or they did not qualify. */
  my_reward?: PartyReward;
}

/** One member's contribution: display only, it does not decide the reward. */
export interface PartyContribution {
  /** Character id (matches `snapshot.party.members[].character_ref`). */
  character: EntityId;
  damage_dealt: number;
  damage_taken: number;
  /** Met the participation rule (enough time in the fight and some damage dealt or taken); otherwise no share. */
  participated: boolean;
  /** How this member's fight ended; absent on events from before the field existed. */
  outcome?: MemberOutcome;
  /** This member's own share (only when they won and qualified). */
  reward?: PartyReward;
}

export type MemberOutcome = 'won' | 'fled' | 'fell' | 'draw';
export const MEMBER_OUTCOMES: readonly MemberOutcome[] = ['won', 'fled', 'fell', 'draw'];

export interface PartyReward {
  experience: number;
  gold: number;
  drops: string[];
}

/** One readable line of a battle's text log (built from frame events on the client). */
export interface LogLine {
  tick: number;
  text: string;
}
