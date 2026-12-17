export interface Stats {
  max_hp: number;
  max_mp: number;
  attack: number;
  defense: number;
  accuracy: number;
  evasion: number;
}

/**
 * Where an attribute's points come from (design/33 "설명 가능성"): the stat formula, gear, a skill
 * passive, a weapon mastery or an activity passive (단련). Unknown values are shown by `ref`.
 */
export type AttributePartSource = 'stat' | 'gear' | 'skill' | 'passive' | 'mastery' | (string & {});

export interface AttributePart {
  source: AttributePartSource;
  /** Stat id, item id, skill id … the part comes from. */
  ref: string;
  value: number;
}

/** A derived value (공격력, 최대 HP, 공격 속도 …) with the list that adds up to it. */
export interface AttributeEntry {
  /** `max_hp`, `attack`, `crit_chance`, `move_speed`, `attack_speed` … data-driven; unknown ids are shown by id. */
  id: string;
  value: number;
  parts: AttributePart[];
}

/**
 * One base stat (스탯): `total = base + growth + allocated + trained`. The set (힘 `str`, 체력
 * `vit`, 민첩 `agi`, 지능 `int`) is data: the screen draws whatever list the server sends.
 * Values reach the thousands at level 999; never assume a width.
 */
export interface StatEntry {
  id: string;
  total: number;
  /** Class base. */
  base: number;
  /** Automatic class growth (already floored). */
  growth: number;
  /** Level points the player spent. */
  allocated: number;
  /** Training (수련) points. */
  trained: number;
}

/**
 * `GET allocation_preview`: the server's own answer to "what would +1 do" for every stat, before
 * the player confirms. Read-only; `state_version` is the version it was computed at.
 */
export interface AllocationPreview {
  unspent_points: number;
  state_version: number;
  stats: { stat: string; attributes: { id: string; before: number; after: number }[] }[];
}

/** Activity passive (단련): 5 levels; `next_at` is absent at the top level. */
export interface PassiveEntry {
  id: string;
  level: number;
  progress: number;
  next_at?: number;
}

/** 자동 수련 state of the snapshot (only while running): the dummy kind, hits so far and the stats that gained +1. */
export interface AutoTraining {
  kind: 'dummy_melee' | 'staff_dummy';
  hits: number;
  gained: string[];
}

/** Training (수련) progress of one stat: the activity counter toward the next +1. */
export interface TrainingEntry {
  stat: string;
  progress: number;
  next_at: number;
  /** Training points already gained. */
  gained: number;
  /** Most points this stat may gain at the current level. */
  cap: number;
  /** +1s still possible today (game day). */
  daily_left: number;
}
