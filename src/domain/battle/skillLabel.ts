import { skillName } from '../labels';
import type { SkillDef, UnitSkillDef } from '../skills';
import { FIRST_SEEN_NOTE } from './logText';

export type SkillLabel = (id: string) => string;

/**
 * How a skill id reads in a speech bubble: the name the server gave in `catalog.skills` (the player's
 * learned or seen skills) or `catalog.unit_skills` (a monster's signature skills), then the static labels.
 * A skill nobody has named yet reads "처음 보는 기술", never "알 수 없는 스킬" and never its raw id.
 */
export function skillLabeler(catalog?: {
  skills?: readonly Pick<SkillDef, 'id' | 'name'>[];
  unit_skills?: readonly Pick<UnitSkillDef, 'id' | 'name'>[];
}): SkillLabel {
  const names = new Map<string, string>();
  for (const s of catalog?.unit_skills ?? []) names.set(s.id, s.name);
  for (const s of catalog?.skills ?? []) names.set(s.id, s.name);
  const unnamed = skillName(undefined);
  return (id) => {
    const named = names.get(id);
    if (named) return named;
    const fallback = skillName(id);
    return fallback === unnamed ? FIRST_SEEN_NOTE : fallback;
  };
}
