import type { Stats } from './stats';
import type { EntityId, SpeciesId } from './types';
import type { Variant } from './variant';

/** One command slot per unit regardless of kind; the fallback when the server sends no `slots_cap` (it follows the owner level up to 12, D-034 A). */
export const ARMY_SLOT_LIMIT = 8;

export type UnitKind =
  { type: 'mercenary' } | { type: 'soldier' } | { type: 'captured_monster'; species: SpeciesId };

export type UnitStatus = 'ready' | 'injured';

/** Unit rarity (design/33 D-131); unknown future values are drawn as plain text. */
export type UnitRarity = 'common' | 'rare' | 'epic' | 'legendary' | (string & {});

/** One base stat of a unit sheet: `total = base + growth + allocated`, never above `cap` (rarity cap). */
export interface UnitStatEntry {
  id: string;
  total: number;
  base: number;
  growth: number;
  allocated: number;
  cap: number;
  /** At the cap: a point cannot go here even when some are left. */
  capped: boolean;
}

/** The next promotion step of a unit's job (`army.units[].job.next`); absent at the line's end or the rarity cap. */
export interface UnitJobNext {
  job_id: string;
  name: string;
  min_level: number;
  /** Condition progress (D-147: conditions replace the gold cost). */
  progress: PromoteProgress;
  can_promote: boolean;
  blocked_reason?:
    | 'level_too_low'
    | 'not_enough_wins'
    | 'not_enough_service'
    | 'line_count_too_low'
    | 'morale_too_low'
    | 'recent_lapse'
    | 'needs_boss_fight'
    | (string & {});
}

/** `current` toward `required` of one promotion condition. */
export interface Counter {
  current: number;
  required: number;
}

/** `job.next.progress`; `boss_fights` only when the step is the final tier. */
export interface PromoteProgress {
  level: Counter;
  wins: Counter;
  service_days: Counter;
  line_count: Counter;
  morale: Counter;
  /** No lapse (desertion warning) recently. */
  lapse_free: boolean;
  boss_fights?: Counter;
}

export interface UnitJob {
  id: string;
  line: string;
  /** 1..3 */
  tier: number;
  name: string;
  max_tier: number;
  next?: UnitJobNext;
}

export interface Unit {
  /** Unique id; captured monsters keep it for life. */
  id: EntityId;
  name: string;
  kind: UnitKind;
  stats: Stats;
  hp: number;
  status: UnitStatus;
  /** Server verdict: can go into the next battle (ready, HP above 0, morale 20+). Absent = false; never guessed. */
  battle_ready?: boolean;
  /** 0–100 (always sent with army upkeep; design/24). */
  morale?: number;
  /** Mercenary daily wage; absent otherwise. */
  wage?: number;
  hired_at?: number;
  /** Tamed monsters only: the server says whether a feed would work now (food, ready, not fed today). */
  can_feed?: boolean;
  /** Tamed-monster growth (design/26); absent on mercenaries, soldiers and old responses. */
  species?: SpeciesId;
  level?: number;
  /** Total XP. */
  xp?: number;
  /** XP still needed for the next level; absent at the unit's level cap. */
  xp_to_next?: number;
  /** Highest level the owner's level allows; a unit at it cannot gain XP. */
  level_cap?: number;
  /** 0–100. */
  bond?: number;
  /** Unlocked signature skill ids, resolved with `catalog.unit_skills`. */
  skills?: string[];
  /** Stat sheet (design/33 D-131); absent on units without one (old servers, some captures). */
  rarity?: UnitRarity;
  base_stats?: Record<string, number>;
  growth_milli?: Record<string, number>;
  allocated?: Record<string, number>;
  /** The four stats in the server's order, with composition and cap. */
  stat_entries?: UnitStatEntry[];
  unspent_points?: number;
  /** Job (design/33 D-139): id on the unit, details in `job`. */
  job_id?: string;
  job?: UnitJob;
  /** Individual variant (D-045 B); absent on old responses, which read as an ordinary individual. */
  variant?: Variant | null;
}

/** What the next settlement would cost, and what is missing. */
export interface UpkeepPreview {
  wage_total: number;
  food_needed: number;
  gold: number;
  food: number;
  shortfall?: { wage: number; food: number };
}

export interface Army {
  units: Unit[];
  /** PHASE 2 */
  slots_cap?: number;
  upkeep_preview?: UpkeepPreview;
  /** 통솔 tier 0..4 (design/34 H-2); absent until the server sends it (server #443). Shown as a phrase only. */
  leadership_tier?: number;
}

/** The server keeps at most this many waiting captures; a 4th auto-releases the oldest (SRV-20). */
export const PENDING_LIMIT = 3;

/**
 * Captured monsters waiting for enlist / release / replace because the army was full. They use
 * no slot and keep their id. Oldest capture first. Absent on the wire means empty.
 */
export interface PendingTamed {
  units: Unit[];
}

/** Delegated-combat preset. */
export type Tactic = 'attack' | 'balanced' | 'retreat';
export const TACTICS: readonly Tactic[] = ['attack', 'balanced', 'retreat'];

export interface ArmySummary {
  mercenaries: number;
  soldiers: number;
  monsters: number;
  /** Slots in use: one per unit whatever its kind. */
  used: number;
  limit: number;
}

export function summarizeArmy(
  army: Army,
  limit: number = army.slots_cap ?? ARMY_SLOT_LIMIT,
): ArmySummary {
  const count = (type: UnitKind['type']) => army.units.filter((u) => u.kind.type === type).length;
  return {
    mercenaries: count('mercenary'),
    soldiers: count('soldier'),
    monsters: count('captured_monster'),
    used: army.units.length,
    limit,
  };
}
