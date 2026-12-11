import { SPECIES, ENCOUNTER_AT, MOCK_MAP, TIME_SCALE } from './seed';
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

/** cancel_move: go back to the departure node (server crate: `move_cancelled { returned_to }`). */
export function cancelMove({ state }: Ctx): MockResponse {
  const m = state.movement;
  if (!m) return reject(state, 'NOT_MOVING', '이동 중이 아닙니다.');
  state.character.position = { type: 'at_node', location: m.from };
  state.movement = null;
  confirm(
    state,
    { kind: 'move_cancelled', payload: { returned_to: m.from } },
    '출발지로 돌아왔다.',
  );
  return accept(state, null, 0);
}

/** Lazy world tick: resolve an arrival whose time has passed, then the encounter at the arrival. */
export function settleArrival({ state, gameSeconds }: Ctx): void {
  const m = state.movement;
  if (!m || gameSeconds() < m.arrives_at_seconds) return;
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
