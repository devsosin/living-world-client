import { TACTICS, type Tactic } from '@/domain/army';
import type { MockResponse } from './idempotency';
import { SPECIES } from './seed';
import { accept, confirm, reject, type Ctx } from './worldState';

/**
 * enlist_unit: add the encountered unit to the army. Mock stand-in for "capture succeeded";
 * real taming happens in combat (client#8). The unit keeps the encounter's entity id.
 */
export function enlistUnit({ state, slotLimit }: Ctx, targetId: string | undefined): MockResponse {
  const enc = state.encounter;
  if (!enc || String(enc.id) !== targetId) {
    return reject(state, 'TARGET_NOT_FOUND', '대상 조우가 없습니다.');
  }
  const species = SPECIES[enc.species];
  if (!species || !enc.tameable) {
    return reject(state, 'INVALID_ACTION', '편입할 수 없는 대상입니다.');
  }
  if (state.units.length >= slotLimit) {
    return reject(state, 'SQUAD_FULL', '지휘 슬롯이 가득 찼습니다. 방생하거나 교체하세요.');
  }
  const unit = {
    id: enc.id,
    name: enc.name,
    kind: { type: 'captured_monster', species: enc.species },
    stats: species.stats,
    hp: species.stats.max_hp,
    status: 'ready',
  } as const;
  state.units.push(unit);
  state.encounter = null;
  confirm(
    state,
    { kind: 'unit_enlisted', payload: { unit } },
    `${enc.name}을(를) 부대에 편입했다.`,
  );
  return accept(state, null, 0);
}

export function releaseUnit({ state }: Ctx, targetId: string | undefined): MockResponse {
  const index = state.units.findIndex((u) => String(u.id) === targetId);
  const unit = state.units[index];
  if (!unit) return reject(state, 'TARGET_NOT_FOUND', '부대에 그런 유닛이 없습니다.');
  state.units.splice(index, 1);
  confirm(
    state,
    { kind: 'state_changed', payload: { cause: { type: 'unit_released', unit_id: unit.id } } },
    `${unit.name}을(를) 방생했다.`,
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

/** rest: restore HP/MP to the maximum; not while moving. */
export function rest({ state }: Ctx): MockResponse {
  if (state.movement) return reject(state, 'INVALID_ACTION', '이동 중에는 쉴 수 없습니다.');
  const { stats } = state.character;
  state.character.hp = stats.max_hp;
  state.character.mp = stats.max_mp;
  confirm(
    state,
    {
      kind: 'state_changed',
      payload: { cause: { type: 'rested', hp: stats.max_hp, mp: stats.max_mp } },
    },
    '휴식하며 체력을 회복했다.',
  );
  return accept(state, null, 0);
}
