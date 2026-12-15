import type { Unit } from './army';
import type { UnitSkillDef } from './skills';

/** What a tamed monster's growth block shows. `null` for units without growth data (older servers, mercenaries). */
export interface GrowthView {
  level: number;
  levelCap?: number;
  /** XP bar fill 0..1 toward the next level; full when nothing more can be gained yet. */
  xpRatio: number;
  xp: number;
  /** XP still needed; absent when the unit is at its cap. */
  xpToNext?: number;
  /** At the level the owner's level allows: no XP until the owner levels up. */
  capped: boolean;
  bond?: number;
  /** Unlocked skills only; locked ones are never shown (owner decision 2026-12-15). */
  skills: { id: string; name: string; description?: string }[];
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export function growthView(
  unit: Unit,
  unitSkills: readonly UnitSkillDef[] = [],
): GrowthView | null {
  if (unit.level === undefined) return null;
  const xp = unit.xp ?? 0;
  const capped = unit.xp_to_next === undefined;
  return {
    level: unit.level,
    levelCap: unit.level_cap,
    xp,
    xpToNext: unit.xp_to_next,
    // `xp` is the running total and `xp_to_next` the rest of the way, so xp + xp_to_next is the next threshold.
    xpRatio: capped ? 1 : clamp01(xp / (xp + (unit.xp_to_next ?? 0) || 1)),
    capped,
    bond: unit.bond === undefined ? undefined : Math.min(100, Math.max(0, unit.bond)),
    skills: (unit.skills ?? []).map((id) => {
      const def = unitSkills.find((s) => s.id === id);
      return { id, name: def?.name ?? id, description: def?.description };
    }),
  };
}
