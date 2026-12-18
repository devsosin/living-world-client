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
 * One base stat (스탯). `total` is the final value and may exceed `base + growth + allocated`:
 * training and hidden 단련 add to it, and the difference is never shown as a line (owner,
 * 2026-12-18). The set (힘 `str`, 체력 `vit`, 민첩 `agi`, 지능 `int`) is data: the screen draws
 * whatever list the server sends. Values reach the thousands at level 999; never assume a width.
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

/**
 * Activity passive or weapon mastery (단련): `level` 1..5 and the server's coarse `phrase` for it.
 * No counter and no next-tier value exist on the wire (owner, 2026-12-18); show `phrase` as is.
 */
export interface PassiveEntry {
  id: string;
  level: number;
  phrase: string;
}

/** 자동 수련 state of the snapshot (only while running): the dummy kind, the stats that gained +1. */
export interface AutoTraining {
  kind: 'dummy_melee' | 'staff_dummy';
  gained: string[];
}

/**
 * Training (수련) counters of one stat. The server no longer sends them (server #464); only the
 * mock keeps them as its hidden state and strips them from its snapshot. The UI never reads them.
 */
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
