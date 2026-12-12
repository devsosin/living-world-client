import { SPECIES, ENCOUNTER_AT, MOCK_MAP, TIME_SCALE } from './seed';
import { cancelPointMove, settlePointMove } from './pointMoves';
import { accept, confirm, reject, type Ctx } from './worldState';
import type { MockResponse } from './idempotency';

/** move_to_location: target must be a location joined to the current node by an open route. */
export function startMove({ state, gameSeconds }: Ctx, targetId: string | undefined): MockResponse {
  if (!MOCK_MAP.locations.some((l) => l.id === targetId)) {
    return reject(state, 'TARGET_NOT_FOUND', '목적지를 찾을 수 없습니다.');
  }
  if (state.movement) return reject(state, 'ALREADY_MOVING', '이미 이동 중입니다.');
  const here = state.character.position;
  const route =
    here.type === 'at_node'
      ? MOCK_MAP.routes.find(
          (r) =>
            !r.blocked &&
            ((r.a === here.location && r.b === targetId) ||
              (r.b === here.location && r.a === targetId)),
        )
      : undefined;
  if (here.type !== 'at_node' || !route) {
    return reject(state, 'NOT_ADJACENT', '바로 이동할 수 없는 곳입니다.');
  }

  const start = gameSeconds();
  const end = start + route.duration_minutes * 60;
  state.movement = {
    route: route.id,
    from: here.location,
    to: targetId as string,
    started_at_seconds: start,
    arrives_at_seconds: end,
  };
  state.character.position = {
    type: 'on_route',
    route: route.id,
    from: here.location,
    to: targetId as string,
    departed_at: start,
  };
  state.encounter = null;
  confirm(state, { kind: 'move_started', payload: state.movement }, '이동을 시작했다.');
  return accept(state, { start, end }, (end - start) / TIME_SCALE);
}

/** cancel_move: stop where the character is on the route (server: `Position::StoppedOnRoute`). */
export function cancelMove(ctx: Ctx): MockResponse {
  const { state, gameSeconds } = ctx;
  const m = state.movement;
  if (!m) return reject(state, 'NOT_MOVING', '이동 중이 아닙니다.');
  if (m.path) {
    cancelPointMove(ctx, m);
    return accept(state, null, 0);
  }
  if (!m.route || !m.from || !m.to)
    return reject(state, 'INVALID_ACTION', '이동 정보가 올바르지 않습니다.');
  const total = m.arrives_at_seconds - m.started_at_seconds;
  const traveled = Math.min(total, Math.max(0, gameSeconds() - m.started_at_seconds));
  state.character.position = {
    type: 'stopped_on_route',
    route: m.route,
    from: m.from,
    to: m.to,
    traveled_seconds: traveled,
  };
  state.movement = null;
  confirm(state, { kind: 'move_cancelled', payload: { returned_to: m.from } }, '이동을 멈췄다.');
  return accept(state, null, 0);
}

/** Lazy world tick: resolve an arrival whose time has passed, then the encounter at the arrival. */
export function settleArrival(ctx: Ctx): void {
  const { state, gameSeconds } = ctx;
  const m = state.movement;
  if (m?.path) return settlePointMove(ctx, m);
  if (!m?.to || gameSeconds() < m.arrives_at_seconds) return;
  state.character.position = { type: 'at_node', location: m.to };
  state.movement = null;
  confirm(state, { kind: 'move_completed', payload: { location: m.to } }, '목적지에 도착했다.');
  const speciesId = ENCOUNTER_AT[m.to];
  const species = speciesId ? SPECIES[speciesId] : undefined;
  if (speciesId && species) {
    state.encounter = {
      id: state.nextEntityId++,
      species: speciesId,
      name: species.name,
      tameable: species.capturable,
    };
    confirm(
      state,
      { kind: 'encounter_started', payload: { encounter: state.encounter } },
      `${species.name}와(과) 마주쳤다.`,
    );
  }
}
