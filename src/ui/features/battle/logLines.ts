import type { BattleFrame, BattleStartInfo, FrameEvent, LogLine } from '@/domain/battle';
import { FIRST_SEEN_NOTE, isSkillNamed, logSkillName } from '@/domain/battle';
import type { SkillDef } from '@/domain/skills';
import type { EntityId } from '@/domain/types';
import { unitLabels } from './fieldView';

/** Text log lines kept on screen. */
export const LOG_LIMIT = 40;

type Skills = readonly Pick<SkillDef, 'id' | 'name'>[];

function skillLine(
  tick: number,
  head: string,
  id: string,
  tail: string,
  skills: Skills | undefined,
  first: boolean,
): LogLine {
  const name = logSkillName(skills, id);
  return {
    tick,
    text: `${head}${name}${tail}${first ? ` (${FIRST_SEEN_NOTE})` : ''}`,
    skill: { id, head, tail, first },
  };
}

function describe(
  tick: number,
  event: FrameEvent,
  name: (id: EntityId) => string,
  skills: Skills | undefined,
  hostile: ReadonlySet<EntityId>,
  noted: Set<string>,
): LogLine {
  const plain = (text: string): LogLine => ({ tick, text });
  switch (event.type) {
    case 'attacked':
      return plain(
        event.hit
          ? `${name(event.attacker)} → ${name(event.target)} ${event.critical ? '치명타!' : '공격,'} 피해 ${event.damage} (HP ${event.target_hp})`
          : `${name(event.attacker)} → ${name(event.target)} 공격이 빗나감`,
      );
    case 'defeated':
      return plain(`${name(event.unit)} 쓰러짐`);
    case 'skill_used':
    case 'unit_skill_used': {
      // An enemy's skill nobody has named yet is a first sighting: note it once per log.
      const first =
        hostile.has(event.unit) && !isSkillNamed(skills, event.skill) && !noted.has(event.skill);
      if (first) noted.add(event.skill);
      const tail = event.target !== undefined ? ` → ${name(event.target)}` : '';
      return skillLine(tick, `${name(event.unit)} 스킬 `, event.skill, tail, skills, first);
    }
    case 'tame_attempted':
      return plain(
        `${name(event.unit)} → ${name(event.target)} 포획 ${event.success ? '성공' : '실패'}`,
      );
  }
}

/** The frame's events as readable lines, in the order the server sent them. */
export function describeFrame(
  start: BattleStartInfo,
  frame: BattleFrame,
  names?: ReadonlyMap<EntityId, string>,
  skills?: Skills,
  /** Skill ids that already carry the first-sighting note in this log. */
  alreadyNoted: ReadonlySet<string> = new Set(),
): LogLine[] {
  const labels = unitLabels(start, names);
  const name = (id: EntityId) => labels.get(id) ?? `유닛 ${id}`;
  const hostile = new Set(start.units.filter((u) => u.side === 'hostile').map((u) => u.id));
  const noted = new Set(alreadyNoted);
  // Only the newest lines can stay on screen; a big fight reports hundreds of events per tick.
  return frame.events
    .slice(-LOG_LIMIT)
    .map((e) => describe(frame.tick, e, name, skills, hostile, noted));
}

export function appendLog(log: LogLine[], lines: LogLine[]): LogLine[] {
  return lines.length ? [...log, ...lines].slice(-LOG_LIMIT) : log;
}
