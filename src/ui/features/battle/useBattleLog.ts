import { useState } from 'react';
import type { BattleFrame, BattleStartInfo, LogLine } from '@/domain/battle';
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
): LogLine[] {
  const [seen, setSeen] = useState<{ tick: number; lines: LogLine[] }>({
    tick: -1,
    lines: [],
  });
  if (frame && frame.tick !== seen.tick) {
    setSeen({
      tick: frame.tick,
      lines: appendLog(seen.lines, describeFrame(start, frame, names)),
    });
  }
  return seen.lines;
}
