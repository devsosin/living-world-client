import type { Character } from './character';
import { formatCompact, formatCount } from './numberFormat';

/** "Lv.34" with digit grouping (no cap marker: owner decision). */
export function levelText(c: Pick<Character, 'level'>): string {
  return `Lv.${formatCount(c.level)}`;
}

/** Progress inside the current level; `null` when the server sent no thresholds or the level is capped. */
export interface ExpProgress {
  /** Exp earned in this level. */
  into: number;
  /** Exp the level needs in total. */
  span: number;
  /** Compact text: "1.2만 / 5.5만". */
  text: string;
  /** Full numbers for the accessible name. */
  spoken: string;
}

export function expProgress(
  c: Pick<Character, 'exp' | 'level' | 'level_cap' | 'exp_level_start' | 'exp_next_level'>,
): ExpProgress | null {
  const { exp_level_start: start, exp_next_level: next } = c;
  if (start === undefined || next == null) return null;
  if (c.level_cap !== undefined && c.level >= c.level_cap) return null;
  const span = next - start;
  if (span <= 0) return null;
  const into = Math.min(span, Math.max(0, c.exp - start));
  return {
    into,
    span,
    text: `${formatCompact(into)} / ${formatCompact(span)}`,
    spoken: `경험치 ${formatCount(into)} / ${formatCount(span)}`,
  };
}
