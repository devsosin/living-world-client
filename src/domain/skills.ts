import type { Stats } from './stats';
import type { WeaponType } from './items';

export type SkillKind = 'active' | 'passive' | 'exploration' | 'support' | string;

/** Only discovered skills exist in the catalog. Discovery conditions are never sent (D-035). */
export interface SkillDef {
  id: string;
  name: string;
  kind: SkillKind;
  description?: string;
  /**
   * Learned (usable) vs only discovered, e.g. seen on an enemy (D-068). Absent = learned: today's servers
   * send learned skills only. A discovered-only skill is never usable until learned (owner, 2026-12-15).
   */
  learned?: boolean;
  /** Vague learning hint, sent only while `learned` is false (D-074, D-080). */
  hint?: string;
  /** Hashed icon file name, sent only for discovered skills (design/25). */
  icon?: string;
  /**
   * Usable with the equipped weapon right now. Sent only when false (a weapon technique whose weapon
   * family is not held); absent = usable. Spells have no weapon family and are always usable.
   */
  usable?: boolean;
  /** Weapon family a weapon technique needs; why `usable` is false. Absent for spells and the like. */
  requires_weapon?: WeaponType;
  /** Stat requirements, shown once the skill is discovered (D-039). */
  requirements?: Partial<Stats>;
  mastery_effects?: string[];
}

/** A tamed monster's signature skill. Not secret, but only unlocked ones are shown (owner decision). */
export interface UnitSkillDef {
  id: string;
  species: string;
  name: string;
  kind: SkillKind;
  unlock_level: number;
  description?: string;
}

/** Quantised on the wire; absent at the highest step. */
export type MasteryFill = 0 | 0.25 | 0.5 | 0.75;

export interface SkillProgress {
  skill: string;
  mastery: number;
  fill?: MasteryFill;
}

/** Weapon proficiency is not secret: exact level and progress (0..1). */
export interface WeaponProficiency {
  weapon_type: WeaponType;
  level: number;
  progress: number;
}

/** Steps shown by the vague mastery bar (D-037): 0..3 filled of 4; a missing `fill` is full. */
export const MASTERY_STEPS = 4;
export function masterySteps(fill: number | undefined): number {
  if (fill === undefined) return MASTERY_STEPS;
  return Math.min(MASTERY_STEPS - 1, Math.max(0, Math.round(fill * MASTERY_STEPS)));
}
