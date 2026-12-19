import type { Equipment, StartingWeaponOption } from './items';
import type { MapPoint } from './map';
import type { SkillProgress, WeaponProficiency } from './skills';
import type {
  AttributeEntry,
  AutoTraining,
  PassiveEntry,
  StatEntry,
  Stats,
  TrainingEntry,
} from './stats';
import type { EntityId, GameSeconds, LocationId, RouteId } from './types';

/**
 * On a node, travelling `from` → `to` on a route since `departed_at`, or stopped on a route after
 * a cancel (`traveled_seconds` game seconds from `from` toward `to`; the clock no longer matters).
 *
 * `at_point`: standing on an arbitrary map point (a point move ended, was cancelled or met an
 * encounter); `on_path`: moving to a point (server PR #44).
 */
export type Position =
  | { type: 'at_node'; location: LocationId }
  | { type: 'at_point'; point: MapPoint }
  /** Moving to a point (server PR #44); the path is in `movement.path`. */
  | { type: 'on_path'; departed_at: GameSeconds; to: MapPoint }
  | {
      type: 'on_route';
      route: RouteId;
      from: LocationId;
      to: LocationId;
      departed_at: GameSeconds;
    }
  | {
      type: 'stopped_on_route';
      route: RouteId;
      from: LocationId;
      to: LocationId;
      traveled_seconds: GameSeconds;
    };

export interface ItemStack {
  item: string;
  count: number;
}

export interface Inventory {
  stacks: ItemStack[];
  /** PHASE 2: bag slots (24); absent on older servers. */
  capacity?: number;
}

/** `adventurer` until a class is chosen; later values appear as the server unlocks them. */
export type Job = 'adventurer' | 'warrior' | 'mage' | 'scout' | 'ranger' | 'merchant' | 'sentinel';

/** A class the player may take now (`choose_class` from the adventurer, `advance_class` afterwards). */
export interface ClassOption {
  job: Job;
}

export interface Stamina {
  current: number;
  max: number;
}

export interface Character {
  id: EntityId;
  name: string;
  job: Job;
  level: number;
  exp: number;
  /** Highest level the server allows (999, D-132); absent on older servers: no cap is assumed. */
  level_cap?: number;
  /** Total exp at which the current level began / the next one begins (`null` at the cap). Absent: no exp bar. */
  exp_level_start?: number;
  exp_next_level?: number | null;
  hp: number;
  mp: number;
  stats: Stats;
  gold: number;
  food: number;
  taming: number;
  position: Position;
  skills: string[];
  inventory: Inventory;
  /** Key pouch (D-208): quest items, apart from the bag (no slots, not sold or dropped); absent = empty. */
  key_items?: ItemStack[];
  /** PHASE 1; absent on servers that predate it. */
  stamina?: Stamina;
  /** PHASE 2 fields; all absent on servers that predate it. */
  starting_weapon_chosen?: boolean;
  /** Only while `starting_weapon_chosen` is false. */
  starting_weapon_options?: StartingWeaponOption[];
  /** Classes selectable right now; empty/absent means none (hidden until unlocked). */
  class_options?: ClassOption[];
  weapon_proficiency?: WeaponProficiency[];
  equipment?: Equipment;
  /** Stats with equipment applied; `stats` is the base. */
  effective_stats?: Stats;
  /** Discovered skills only. */
  skill_progress?: SkillProgress[];
  /** design/33 (RULE_VERSION 17); all absent on servers that predate it. Base stats (the object `stats` above stays for one version). */
  base_stats?: StatEntry[];
  /** Level points waiting to be spent (at most 998). */
  unspent_points?: number;
  /** Derived values with their breakdown. */
  attributes?: AttributeEntry[];
  /** 단련. */
  passives?: PassiveEntry[];
  /** 수련. */
  training?: TrainingEntry[];
  /** 자동 수련 (design/34 C): present only while it runs. */
  auto_training?: AutoTraining;
}

/**
 * Max HP/MP the server fills the bars up to: `effective_stats` (gear and passives applied) when the
 * snapshot has them, else the base `stats`. Using base `stats` alone shows "HP 114/110".
 */
export function maxVitals(c: Pick<Character, 'stats' | 'effective_stats'>): {
  max_hp: number;
  max_mp: number;
} {
  const s = c.effective_stats ?? c.stats;
  return { max_hp: s.max_hp, max_mp: s.max_mp };
}
