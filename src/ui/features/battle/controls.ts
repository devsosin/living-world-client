import {
  draftOf,
  reasonText,
  SHORTCUTS,
  type BattleActionCandidate,
  type BattleFrame,
  type BattleInputDraft,
  type BattleStartInfo,
} from '@/domain/battle';
import { skillName } from '@/domain/labels';
import type { EntityId } from '@/domain/types';

/** One control button, ready to render. `draft` is sent only when `enabled`. */
export interface ControlButton {
  key: string;
  label: string;
  shortcut: string;
  /** From the server's candidate; false also when the server sent none. */
  enabled: boolean;
  /** Why it is off, in words (server reason, cooldown shown by the server's own numbers). */
  hint: string | null;
  /** Remaining cooldown in seconds, from the player's frame data. */
  cooldownSeconds: number | null;
  draft: BattleInputDraft | null;
}

const labelOf = (c: BattleActionCandidate): string =>
  c.action_id === 'tame' ? skillName('tame') : skillName(c.skill_id);

const cooldownKey = (c: BattleActionCandidate): string =>
  c.action_id === 'tame' ? 'tame' : (c.skill_id ?? '');

/**
 * Buttons for the skills and the tame attempt, from the latest frame. Whether each is usable is
 * the server's `available_actions` verbatim; MP, range and cooldown are never computed here.
 * Without candidates (none sent yet) every button is off.
 */
export function buildControls(
  start: BattleStartInfo,
  frame: BattleFrame | null,
  playerId: EntityId | null,
): ControlButton[] {
  const candidates = frame?.available_actions ?? [];
  const player = frame?.units.find((u) => u.id === playerId);
  return candidates.map((c, i) => {
    const cd = player?.cd.find((x) => x.skill === cooldownKey(c));
    const cooldownSeconds = cd ? (cd.ticks * start.tick_ms) / 1000 : null;
    return {
      key: `${c.action_id}:${cooldownKey(c)}:${c.target_id ?? ''}`,
      label: labelOf(c),
      shortcut: SHORTCUTS[i] ?? '',
      enabled: c.enabled,
      hint: c.enabled ? null : reasonText(c.reason),
      cooldownSeconds,
      draft: c.enabled ? draftOf(c) : null,
    };
  });
}
