import { withObject } from './narration';
import { PENDING_LIMIT, type Unit } from '@/domain/army';
import type { TamedInfo } from '@/domain/battle';
import { newGrowth } from './growth';
import { SPECIES } from './seed';
import { confirm, type Ctx, type WorldState } from './worldState';

/** The encountered monster as a battle would report it captured; null when none is tameable. */
export function tamedFromEncounter(state: WorldState): TamedInfo | null {
  const enc = state.encounter;
  const species = enc && SPECIES[enc.species];
  if (!enc || !species || !enc.tameable) return null;
  return {
    id: enc.id,
    species: enc.species,
    hp: species.stats.max_hp,
    max_hp: species.stats.max_hp,
  };
}

function unitFrom(state: WorldState, tamed: TamedInfo): Unit | null {
  const species = tamed.species ? SPECIES[tamed.species] : undefined;
  if (!tamed.species || !species) return null;
  const hp = Math.min(tamed.hp, species.stats.max_hp);
  return {
    id: state.nextEntityId++,
    name: species.name,
    kind: { type: 'captured_monster', species: tamed.species },
    stats: species.stats,
    hp,
    status: hp === 0 ? 'injured' : 'ready',
    morale: 70,
    species: tamed.species,
    ...newGrowth(),
  };
}

/**
 * Server rule for captures after a battle: enlist while a slot is free, else wait in the pending
 * list. A 4th waiting capture auto-releases the oldest one (SRV-20, same rule as the server).
 */
export function settleTamed({ state }: Ctx, tamed: TamedInfo[]): void {
  for (const info of tamed) {
    const unit = unitFrom(state, info);
    if (!unit) continue;
    if (state.units.length < state.slotLimit) {
      state.units.push(unit);
      confirm(
        state,
        { kind: 'unit_enlisted', payload: { unit } },
        `${withObject(unit.name)} 부대에 편입했다.`,
      );
      continue;
    }
    state.pending.push(unit);
    confirm(
      state,
      { kind: 'state_changed', payload: { cause: { type: 'tamed_pending', unit_id: unit.id } } },
      `${withObject(unit.name)} 포획했지만 부대가 가득 차 보류했다.`,
    );
    while (state.pending.length > PENDING_LIMIT) {
      const oldest = state.pending.shift()!;
      confirm(
        state,
        {
          kind: 'state_changed',
          payload: { cause: { type: 'pending_auto_released', unit_id: oldest.id } },
        },
        `보류 목록이 가득 차 가장 오래된 ${withObject(oldest.name)} 자동으로 방생했다.`,
      );
    }
  }
}
