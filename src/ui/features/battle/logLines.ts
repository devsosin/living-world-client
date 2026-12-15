import type { BattleFrame, BattleStartInfo, FrameEvent } from '@/domain/battle';
import { skillName } from '@/domain/labels';
import type { EntityId } from '@/domain/types';
import { unitLabels } from './fieldView';

export interface LogLine {
  tick: number;
  text: string;
}

/** Text log lines kept on screen. */
export const LOG_LIMIT = 40;

function describe(event: FrameEvent, name: (id: EntityId) => string): string {
  switch (event.type) {
    case 'attacked':
      return event.hit
        ? `${name(event.attacker)} → ${name(event.target)} 공격, 피해 ${event.damage} (HP ${event.target_hp})`
        : `${name(event.attacker)} → ${name(event.target)} 공격이 빗나감`;
    case 'defeated':
      return `${name(event.unit)} 쓰러짐`;
    case 'skill_used':
    case 'unit_skill_used':
      return event.target !== undefined
        ? `${name(event.unit)} 스킬 ${skillName(event.skill)} → ${name(event.target)}`
        : `${name(event.unit)} 스킬 ${skillName(event.skill)}`;
    case 'tame_attempted':
      return `${name(event.unit)} → ${name(event.target)} 포획 ${event.success ? '성공' : '실패'}`;
  }
}

/** The frame's events as readable lines, in the order the server sent them. */
export function describeFrame(
  start: BattleStartInfo,
  frame: BattleFrame,
  names?: ReadonlyMap<EntityId, string>,
): LogLine[] {
  const labels = unitLabels(start, names);
  const name = (id: EntityId) => labels.get(id) ?? `유닛 ${id}`;
  return frame.events.map((e) => ({ tick: frame.tick, text: describe(e, name) }));
}

export function appendLog(log: LogLine[], lines: LogLine[]): LogLine[] {
  return lines.length ? [...log, ...lines].slice(-LOG_LIMIT) : log;
}
