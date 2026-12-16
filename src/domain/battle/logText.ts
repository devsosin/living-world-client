import { skillName } from '../labels';
import type { SkillDef } from '../skills';

/** Shown on an enemy skill the first time it appears in a battle log and the server has not named it yet. */
export const FIRST_SEEN_NOTE = '처음 보는 기술';

/**
 * Name of a skill in the battle log: the server's catalog (learned or only seen, D-068), then the
 * static labels. A skill the server has not named stays nameless; its id never reaches the screen.
 */
export function logSkillName(
  skills: readonly Pick<SkillDef, 'id' | 'name'>[] | undefined,
  id: string,
) {
  return skills?.find((s) => s.id === id)?.name ?? skillName(id);
}
