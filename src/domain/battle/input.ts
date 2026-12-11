import type { EntityId } from '../types';
import type { BattleId, Tick } from './types';

export const BATTLE_ACTION_IDS = ['move_unit', 'use_skill', 'tame', 'set_auto'] as const;
export type BattleActionId = (typeof BATTLE_ACTION_IDS)[number];

/** What the player intends in a battle; only the player character can be commanded. */
export type BattleInputDraft =
  | { action_id: 'move_unit'; to: { x: number; y: number } }
  | { action_id: 'use_skill'; skill_id: string; target_id?: EntityId }
  | { action_id: 'tame'; target_id: EntityId }
  | { action_id: 'set_auto' };

/** Wire body: the same `POST /worlds/{id}/actions`; `battle_id` marks it as a battle input. */
export type BattleInputRequest = BattleInputDraft & {
  battle_id: BattleId;
  idempotency_key: string;
};

/** Accepted inputs are applied at `applied_tick`; the result shows in a later frame. */
export interface BattleInputAccepted {
  battle_id: BattleId;
  applied_tick: Tick;
}
