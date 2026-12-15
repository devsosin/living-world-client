import { withObject } from './narration';
import { TACTICS, type Tactic, type Unit } from '@/domain/army';
import type { MockResponse } from './idempotency';
import { accept, confirm, reject, type Ctx, type WorldState } from './worldState';

const SQUAD_FULL_MESSAGE = '지휘 슬롯이 가득 찼습니다. 방생하거나 교체하세요.';

const pendingIndex = (state: Ctx['state'], id: string | undefined) =>
  state.pending.findIndex((u) => String(u.id) === id);

/** enlist_unit: move a waiting capture into the army; a full army answers SQUAD_FULL. */
export function enlistUnit({ state }: Ctx, targetId: string | undefined): MockResponse {
  const index = pendingIndex(state, targetId);
  const unit = state.pending[index];
  if (!unit) return reject(state, 'TARGET_NOT_FOUND', '보류 중인 포획 개체가 아닙니다.');
  if (state.units.length >= state.slotLimit) return reject(state, 'SQUAD_FULL', SQUAD_FULL_MESSAGE);
  state.pending.splice(index, 1);
  state.units.push(unit);
  confirm(
    state,
    { kind: 'unit_enlisted', payload: { unit } },
    `${withObject(unit.name)} 부대에 편입했다.`,
  );
  return accept(state, null, 0);
}

/** release_unit: an army unit or a waiting capture; both are removed for good. */
export function releaseUnit({ state }: Ctx, targetId: string | undefined): MockResponse {
  const list = state.units.some((u) => String(u.id) === targetId) ? state.units : state.pending;
  const index = list.findIndex((u) => String(u.id) === targetId);
  const unit = list[index];
  if (!unit) return reject(state, 'TARGET_NOT_FOUND', '부대나 보류 목록에 그런 개체가 없습니다.');
  list.splice(index, 1);
  confirm(
    state,
    { kind: 'state_changed', payload: { cause: { type: 'unit_released', unit_id: unit.id } } },
    `${withObject(unit.name)} 방생했다.`,
  );
  return accept(state, null, 0);
}

/** replace_unit: release an army unit and enlist the waiting capture in its place (full army). */
export function replaceUnit(
  { state }: Ctx,
  targetId: string | undefined,
  replaceTargetId: string | undefined,
): MockResponse {
  const pendingAt = pendingIndex(state, targetId);
  const incoming = state.pending[pendingAt];
  const outAt = state.units.findIndex((u) => String(u.id) === replaceTargetId);
  const outgoing = state.units[outAt];
  if (!incoming || !outgoing) {
    return reject(state, 'TARGET_NOT_FOUND', '보류 개체나 교체할 부대원을 찾을 수 없습니다.');
  }
  if (state.units.length < state.slotLimit) {
    return reject(state, 'INVALID_ACTION', '자리가 있으면 교체 대신 편입하세요.');
  }
  state.pending.splice(pendingAt, 1);
  state.units.splice(outAt, 1, incoming);
  confirm(
    state,
    { kind: 'state_changed', payload: { cause: { type: 'unit_released', unit_id: outgoing.id } } },
    `${withObject(outgoing.name)} 방생했다.`,
  );
  confirm(
    state,
    { kind: 'unit_enlisted', payload: { unit: incoming } },
    `${withObject(incoming.name)} 부대에 편입했다.`,
  );
  return accept(state, null, 0);
}

export function setTactic({ state }: Ctx, targetId: string | undefined): MockResponse {
  const tactic = TACTICS.find((t) => t === targetId) as Tactic | undefined;
  if (!tactic) return reject(state, 'INVALID_ACTION', '알 수 없는 전술입니다.');
  state.tactic = tactic;
  confirm(
    state,
    { kind: 'state_changed', payload: { cause: { type: 'tactic_set', tactic } } },
    '전술을 바꿨다.',
  );
  return accept(state, null, 0);
}

/** Game day a unit was last fed (the server limits feeding to once per unit and game day). */
const fedOn = new WeakMap<object, number>();

/** Server `can_feed`: food left, ready and not fed this game day (captured monsters only). */
export function canFeed(state: WorldState, unit: Unit): boolean {
  return (
    unit.kind.type === 'captured_monster' &&
    unit.status === 'ready' &&
    state.supplies.food > 0 &&
    fedOn.get(unit) !== Math.floor(state.clock() / 86_400)
  );
}

/** feed_unit: a captured monster in the army, once per game day, bond +3. Food is not modelled in the mock. */
export function feedUnit({ state }: Ctx, targetId: string | undefined): MockResponse {
  const unit = state.units.find((u) => String(u.id) === targetId);
  if (!unit) return reject(state, 'TARGET_NOT_FOUND', '부대에 그런 유닛이 없습니다.');
  if (unit.kind.type !== 'captured_monster') {
    return reject(state, 'INVALID_ACTION', '포획 몬스터에게만 먹일 수 있습니다.');
  }
  const day = Math.floor(state.clock() / 86_400);
  if (fedOn.get(unit) === day) return reject(state, 'INVALID_ACTION', '오늘 이미 먹였습니다.');
  if (state.supplies.food < 1) return reject(state, 'INVALID_ACTION', '식량이 없습니다.');
  state.supplies.food -= 1;
  fedOn.set(unit, day);
  const bond = Math.min(100, (unit.bond ?? 0) + 3);
  unit.bond = bond;
  confirm(
    state,
    { kind: 'bond_changed', payload: { unit_id: unit.id, delta: 3, bond, reason: 'fed' } },
    `${withObject(unit.name)} 먹였다.`,
  );
  return accept(state, null, 0);
}
