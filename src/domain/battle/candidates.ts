import type { EntityId } from '../types';
import type { BattleErrorCode } from './errors';
import type { BattleInputDraft } from './input';

/**
 * One in-battle action the server offers the player right now, with whether it can be used.
 * The client never works this out itself (range, MP and cooldown are the server's rules); it only
 * shows `enabled` / `reason`. Carried in each frame as `available_actions` (PHASE 0 hypothesis,
 * the server does not send it yet; see the PR notes).
 */
export interface BattleActionCandidate {
  action_id: 'use_skill' | 'tame';
  /** For `use_skill`. */
  skill_id?: string;
  target_id?: EntityId;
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

export const reasonText = (code: string | null | undefined): string =>
  (code && BATTLE_REASON_TEXT[code]) || '입력이 거절되었다';

/** Display data of a skill id (labels only; costs and cooldowns come from the server). */
export const SKILL_LABEL: Record<string, string> = {
  fireball: '화염구',
  guard: '방패 방어',
};

/** The input a candidate stands for; the caller sends it only when `enabled`. */
export function draftOf(c: BattleActionCandidate): BattleInputDraft | null {
  if (c.action_id === 'tame') {
    return c.target_id === undefined ? null : { action_id: 'tame', target_id: c.target_id };
  }
  return c.skill_id
    ? { action_id: 'use_skill', skill_id: c.skill_id, target_id: c.target_id }
    : null;
}

/** Keyboard shortcut per skill/tame, in button order. */
export const SHORTCUTS = ['1', '2', '3'] as const;
