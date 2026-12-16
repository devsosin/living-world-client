import type { BattleFrame, BattleStartInfo, FrameEvent, LogLine } from '@/domain/battle';
import type { EntityId } from '@/domain/types';
import { unitLabels } from './fieldView';

/** Text log lines kept on screen. */
export const LOG_LIMIT = 40;

function describe(tick: number, event: FrameEvent, name: (id: EntityId) => string): LogLine | null {
  const plain = (text: string): LogLine => ({ tick, text });
  switch (event.type) {
    case 'attacked':
    case 'healed':
      // Per-hit damage and healing float over the unit instead (DamageFx); a line per hit buries the lines that matter.
      return null;
    case 'defeated':
      return plain(`${name(event.unit)} 쓰러짐`);
    case 'skill_used':
    case 'unit_skill_used':
      // The speech bubble and the floating damage number say it; a line per skill buries the lines that matter.
      return null;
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
): LogLine[] {
  const labels = unitLabels(start, names);
  const name = (id: EntityId) => labels.get(id) ?? `유닛 ${id}`;
  // Only the newest lines can stay on screen; a big fight reports hundreds of events per tick.
  return frame.events
    .filter((e) => e.type !== 'attacked' && e.type !== 'healed')
    .slice(-LOG_LIMIT)
    .flatMap((e) => describe(frame.tick, e, name) ?? []);
}

export function appendLog(log: LogLine[], lines: LogLine[]): LogLine[] {
  return lines.length ? [...log, ...lines].slice(-LOG_LIMIT) : log;
}
