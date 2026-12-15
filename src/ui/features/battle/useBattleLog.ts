import { useState } from 'react';
import type { BattleFrame, BattleStartInfo, LogLine } from '@/domain/battle';
import type { SkillDef } from '@/domain/skills';
import { appendLog, describeFrame } from './logLines';

/**
 * Text log of the frame events seen so far. Adjusts state while rendering (the documented
 * "derive from props" pattern) instead of in an effect, so a frame never shows without its line.
 * Frames skipped by the network are simply missing; the result panel is the server's summary.
 */
export function useBattleLog(
  start: BattleStartInfo,
  frame: BattleFrame | null,
  names?: ReadonlyMap<number, string>,
  skills?: readonly Pick<SkillDef, 'id' | 'name'>[],
): LogLine[] {
  const [seen, setSeen] = useState<{ tick: number; lines: LogLine[] }>({
    tick: -1,
    lines: [],
  });
  if (frame && frame.tick !== seen.tick) {
    const noted = new Set(seen.lines.filter((l) => l.skill?.first).map((l) => l.skill!.id));
    setSeen({
      tick: frame.tick,
      lines: appendLog(seen.lines, describeFrame(start, frame, names, skills, noted)),
    });
  }
  return seen.lines;
}
