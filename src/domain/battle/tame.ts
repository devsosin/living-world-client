import type { EntityId } from '../types';
import type { BattleFrame, Tick } from './types';

/** One `tame_attempted` frame event with the tick it happened in. */
export interface TameAttempt {
  tick: Tick;
  unit: EntityId;
  target: EntityId;
  /** The server's verdict; on success the target left the battle. */
  success: boolean;
}

export function tameAttemptsOf(frame: BattleFrame): TameAttempt[] {
  return frame.events.flatMap((e) =>
    e.type === 'tame_attempted'
      ? [{ tick: frame.tick, unit: e.unit, target: e.target, success: e.success }]
      : [],
  );
}
