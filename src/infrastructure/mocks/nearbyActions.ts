import type { MoveMode } from '@/domain/path';
import type { MockResponse } from './idempotency';
import { startPointMove } from './pointMoves';
import { isEngaged, nearbyAt, nearbyTargetPoint } from './nearbyWorld';
import { reject, type Ctx } from './worldState';

/** approach_nearby: path to where the entry is now; gone → `TARGET_NOT_FOUND` (404). */
export function approachNearby(
  ctx: Ctx,
  targetId: string | undefined,
  mode?: MoveMode,
): MockResponse {
  const { state, gameSeconds } = ctx;
  if (targetId && isEngaged(ctx, targetId))
    return reject(state, 'ENCOUNTER_LOCKED', '이미 조우 중인 개체다');
  const visible = targetId && nearbyAt(ctx).entries.some((e) => e.id === targetId);
  const point = visible ? nearbyTargetPoint(targetId, gameSeconds()) : null;
  if (!point) return reject(state, 'TARGET_NOT_FOUND', '더는 보이지 않는다');
  return startPointMove(ctx, point, mode);
}
