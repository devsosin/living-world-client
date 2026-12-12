import { BATTLE_ERROR_STATUS, type BattleErrorCode, type BattleInputDraft } from '@/domain/battle';
import type { ErrorCode } from '@/domain/actions';

/** Result of `MockBattle.submit`, in wire form (status + body of the action response). */
export interface BattleInputResult {
  status: number;
  body: Record<string, unknown>;
}

export const accepted = (battleId: number, appliedTick: number): BattleInputResult => ({
  status: 200,
  body: { status: 'accepted', battle_id: battleId, applied_tick: appliedTick },
});

export function rejected(
  code: BattleErrorCode | Extract<ErrorCode, 'INVALID_ACTION' | 'TARGET_NOT_FOUND'>,
  message: string,
  stateVersion: number,
): BattleInputResult {
  const status = code in BATTLE_ERROR_STATUS ? BATTLE_ERROR_STATUS[code as BattleErrorCode] : 422;
  return {
    status: code === 'TARGET_NOT_FOUND' ? 404 : status,
    body: { status: 'rejected', code, message, state_version: stateVersion },
  };
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Structure check only (server rule: NaN/negative coordinates, empty skill id → INVALID_ACTION). */
export function isValidInput(i: BattleInputDraft): boolean {
  switch (i.action_id) {
    case 'move_unit':
      return finite(i.to?.x) && finite(i.to?.y) && i.to.x >= 0 && i.to.y >= 0;
    case 'use_skill':
      return typeof i.skill_id === 'string' && i.skill_id !== '';
    case 'tame':
      return finite(i.target_id);
    case 'set_auto':
      return true;
    default:
      return false;
  }
}
