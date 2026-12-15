import { skillName } from '../labels';
import type { SkillDef } from '../skills';
import type { LogLine } from './types';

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

/** True when the server has given this skill a name (catalog entry or static label). */
export const isSkillNamed = (skills: readonly Pick<SkillDef, 'id'>[] | undefined, id: string) =>
  skills?.some((s) => s.id === id) === true || skillName(id) !== skillName(undefined);

/**
 * The line as shown now. A skill line keeps its skill id so it gets the real name once the server
 * reports `skill_seen` (after the fight); the first sighting of an unnamed enemy skill carries a note.
 */
export function lineText(
  line: LogLine,
  skills: readonly Pick<SkillDef, 'id' | 'name'>[] | undefined,
) {
  if (!line.skill) return line.text;
  const { id, head, tail, first } = line.skill;
  return `${head}${logSkillName(skills, id)}${tail}${first ? ` (${FIRST_SEEN_NOTE})` : ''}`;
}
