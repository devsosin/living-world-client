import type { WorldEvent } from './events';
import type { SkillDef } from './skills';

/** 을/를 by the last syllable's final consonant (Hangul only; anything else gets 를). */
export function objectParticle(word: string): '을' | '를' {
  const code = word.charCodeAt(word.length - 1);
  const hangul = code >= 0xac00 && code <= 0xd7a3;
  return hangul && (code - 0xac00) % 28 !== 0 ? '을' : '를';
}

/**
 * Moment text for skill discovery/learning, named from the snapshot catalog. Null when the catalog does not
 * name the skill (yet) or the event is another kind: the caller then shows the server's own text.
 */
export function skillEventText(
  event: WorldEvent,
  skills: readonly Pick<SkillDef, 'id' | 'name'>[] | undefined,
): string | null {
  if (event.kind !== 'skill_seen' && event.kind !== 'skill_learned') return null;
  const name = skills?.find((s) => s.id === event.payload.skill)?.name;
  if (!name) return null;
  return event.kind === 'skill_seen'
    ? `새 기술을 목격했다: ${name}`
    : `깨달음 — ${name}${objectParticle(name)} 익혔다`;
}
