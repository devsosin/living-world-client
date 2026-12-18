import type { Character } from './character';
import type { Catalog } from './items';
import type { SkillDef, SkillProgress } from './skills';
import { weaponNeededText } from './labels';
import { masterySteps } from './skills';
import type { Stats } from './stats';

export interface SkillCard {
  def: SkillDef;
  mastery: number;
  /** Filled steps (0..4) of the vague bar. */
  steps: number;
  /** Requirements the current effective stats do not meet. */
  unmet: { stat: string; needed: number }[];
}

/** What stat checks use: effective stats when the server sends them, else base. */
export const checkedStats = (c: Character): Stats => c.effective_stats ?? c.stats;

export function unmetRequirements(def: SkillDef, stats: Stats): SkillCard['unmet'] {
  return Object.entries(def.requirements ?? {})
    .filter(([stat, needed]) => (stats[stat as keyof Stats] ?? 0) < (needed ?? 0))
    .map(([stat, needed]) => ({ stat, needed: needed ?? 0 }));
}

/**
 * Cards for the skills screen. Only skills that are in the catalog are drawn (D-035): a skill id
 * the catalog does not define — from `character.skills` or progress — is left out, never shown as a placeholder.
 */
export function skillCards(character: Character, catalog: Catalog | undefined): SkillCard[] {
  const progress = new Map<string, SkillProgress>(
    (character.skill_progress ?? []).map((p) => [p.skill, p]),
  );
  const stats = checkedStats(character);
  return (catalog?.skills ?? []).map((def) => {
    const p = progress.get(def.id);
    return {
      def,
      mastery: p?.mastery ?? 1,
      steps: masterySteps(p?.fill),
      unmet: unmetRequirements(def, stats),
    };
  });
}

/** Vague wording for the bar; no number (D-037). */
export function masteryHint(steps: number): string {
  if (steps >= 4) return '완전히 몸에 익었다';
  if (steps === 3) return '거의 다 익었다';
  if (steps === 2) return '꽤 익숙해졌다';
  if (steps === 1) return '조금 감이 잡힌다';
  return '이제 막 깨달았다';
}

/** Usable only once learned. A missing flag means learned (servers before the field send learned skills only). */
export const isLearned = (def: SkillDef): boolean => def.learned !== false;

/** False when a weapon technique needs a weapon family that is not equipped (server flag; absent = usable). */
export const isUsableNow = (def: SkillDef): boolean => def.usable !== false;

/** The short reason a weapon technique is off ("활이 필요해요"), or null while it is usable. */
export const unusableReason = (def: SkillDef): string | null =>
  isUsableNow(def) ? null : weaponNeededText(def.requires_weapon);

/** Learned skills are usable and show mastery; discovered-only ones are listed apart and never as usable. */
export function splitSkillCards(cards: SkillCard[]): { learned: SkillCard[]; seen: SkillCard[] } {
  return {
    learned: cards.filter((c) => isLearned(c.def)),
    seen: cards.filter((c) => !isLearned(c.def)),
  };
}
