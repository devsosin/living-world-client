import { weaponNeededText } from '../labels';
import type { EntityId } from '../types';
import type { BattleErrorCode } from './errors';
import type { BattleInputDraft } from './input';

/**
 * One in-battle action (a skill, or taming) the server offers the player right now, with whether it
 * can be used: ONE entry per skill, not per target. The client never works this out itself (range,
 * MP and cooldown are the server's rules); it only shows `enabled` / `reason`. Carried in each frame
 * as `available_actions`, and in the snapshot's frame.
 */
export interface BattleActionCandidate {
  action_id: 'use_skill' | 'tame';
  /** For `use_skill`. */
  skill_id?: string;
  /**
   * Foes this action can be used on right now (the server checked range, MP, cooldown for each).
   * Empty for a skill without a target (guard). The client picks one when the button is pressed.
   */
  targets?: EntityId[];
  /** For a targeted action: at least one foe in `targets`. */
  enabled: boolean;
  /** Why it is disabled; only the server's codes plus `NOT_TAMEABLE`. */
  reason?: BattleErrorCode | 'NOT_TAMEABLE';
}

/** Player-facing text of a server error code (input rejection or a disabled candidate). */
export const BATTLE_REASON_TEXT: Record<string, string> = {
  OUT_OF_RANGE: '거리가 멀다',
  ON_COOLDOWN: '재사용 대기 중',
  NOT_ENOUGH_MP: 'MP 부족',
  NOT_TAMEABLE: '포획할 수 없는 대상',
  NOT_PLAYER_UNIT: '조작할 수 없는 유닛',
  BATTLE_ENDED: '전투가 끝났다',
  BATTLE_NOT_FOUND: '전투를 찾을 수 없다',
  TARGET_NOT_FOUND: '대상이 없다',
  INVALID_ACTION: '잘못된 입력',
};

/** `weapon`: the family the rejected skill needs, to name it in the `SKILL_WEAPON_REQUIRED` message. */
export const reasonText = (code: string | null | undefined, weapon?: string | null): string =>
  code === 'SKILL_WEAPON_REQUIRED'
    ? weaponNeededText(weapon)
    : (code && BATTLE_REASON_TEXT[code]) || '입력이 거절되었다';

/**
 * The input a candidate stands for, aimed at `target` (chosen by the caller from `c.targets`); the
 * caller sends it only when `enabled`. A skill without targets (guard) takes none.
 */
export function draftOf(c: BattleActionCandidate, target?: EntityId): BattleInputDraft | null {
  if (c.action_id === 'tame') {
    return target === undefined ? null : { action_id: 'tame', target_id: target };
  }
  if (!c.skill_id) return null;
  return target === undefined
    ? { action_id: 'use_skill', skill_id: c.skill_id }
    : { action_id: 'use_skill', skill_id: c.skill_id, target_id: target };
}

/** Keyboard shortcut per skill/tame, in button order. */
export const SHORTCUTS = ['1', '2', '3'] as const;
