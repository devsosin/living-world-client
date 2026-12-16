import type { MoveMode, PathView } from '@/domain/path';
import { beginMove, tickRun } from './runMode';
import { routeTravel } from '@/domain/routeTravel';
import { cancelPointMove, settlePointMove, startPointMove } from './pointMoves';
import { MOCK_MAP, TIME_SCALE } from './seed';
import { accept, confirm, reject, type Ctx } from './worldState';
import type { MockResponse } from './idempotency';

/** move_to_location: target must be a location joined to the current node by an open route. */
export function startMove(
  { state, gameSeconds }: Ctx,
  targetId: string | undefined,
  mode: MoveMode = 'walk',
): MockResponse {
  const target = MOCK_MAP.locations.find((l) => l.id === targetId);
  if (!target) return reject(state, 'TARGET_NOT_FOUND', '목적지를 찾을 수 없습니다.');
  // While moving this is a point move to the location (path only, no route), like the server.
  if (state.movement) return startPointMove({ state, gameSeconds }, target.point, mode);
  const here = state.character.position;
  const route =
    here.type === 'at_node'
      ? MOCK_MAP.routes.find(
          (r) =>
            !r.blocked &&
            ((r.a === here.location && r.b === target.id) ||
              (r.b === here.location && r.a === target.id)),
        )
      : undefined;
  const from =
    here.type === 'at_node' ? MOCK_MAP.locations.find((l) => l.id === here.location) : undefined;
  const travel = route && routeTravel(MOCK_MAP, route);
  if (here.type !== 'at_node' || !route || !from || !travel) {
    return reject(state, 'NOT_ADJACENT', '바로 이동할 수 없는 곳입니다.');
  }

  const start = gameSeconds();
  // A location move is a one-leg path (server PR #44) that also names its route and ends.
  const path: PathView = {
    mode: 'walk',
    points: [from.point, target.point],
    segments: [{ distance_km: Math.round(travel.km * 10) / 10, seconds: travel.seconds }],
    total_seconds: travel.seconds,
    total_distance_km: Math.round(travel.km * 10) / 10,
  };
  const movement = beginMove(state, path, start, mode, {
    route: route.id,
    from: from.id,
    to: target.id,
  });
  const end = movement.arrives_at_seconds;
  state.movement = movement;
  state.character.position = {
    type: 'on_route',
    route: route.id,
    from: from.id,
    to: target.id,
    departed_at: start,
  };
  state.encounter = null;
  confirm(state, { kind: 'move_started', payload: movement }, '');
  return accept(state, { start, end }, (end - start) / TIME_SCALE);
}

/** cancel_move: stop where the character is on the path (`Position::AtPoint`, event `point`). */
export function cancelMove(ctx: Ctx): MockResponse {
  const { state } = ctx;
  const m = state.movement;
  if (!m) return reject(state, 'NOT_MOVING', '이동 중이 아닙니다.');
  cancelPointMove(ctx, m);
  return accept(state, null, 0);
}

/** Lazy world tick: resolve what happened on the path since the last look (encounter, arrival). */
export function settleArrival(ctx: Ctx): void {
  tickRun(ctx);
  const m = ctx.state.movement;
  if (m) settlePointMove(ctx, m);
}
