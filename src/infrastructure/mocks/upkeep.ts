import type { Unit, UpkeepPreview } from '@/domain/army';
import { withObject } from './narration';
import { confirm, type Ctx, type WorldState } from './worldState';

/** Food a unit eats per settlement (captured monsters 2, others 1; design/24). */
const foodOf = (u: Unit) => (u.kind.type === 'captured_monster' ? 2 : 1);

/** Mock stand-in for the server's `battle_ready`: ready, HP above 0, morale 20+. */
export const battleReady = (u: Unit) => u.status === 'ready' && u.hp > 0 && (u.morale ?? 100) >= 20;

/** `army.upkeep_preview`; omitted (undefined) when the army is empty. Mock stand-in for the server's numbers. */
export function upkeepPreview(state: WorldState): UpkeepPreview | undefined {
  if (state.units.length === 0) return undefined;
  const wage_total = state.units.reduce((n, u) => n + (u.wage ?? 0), 0);
  const food_needed = state.units.reduce((n, u) => n + foodOf(u), 0);
  const { gold, food } = state.supplies;
  const wage = Math.max(0, wage_total - gold);
  const short = Math.max(0, food_needed - food);
  return {
    wage_total,
    food_needed,
    gold,
    food,
    ...(wage > 0 || short > 0 ? { shortfall: { wage, food: short } } : {}),
  };
}

/** Dev/test shortcut: a hired mercenary with a daily wage (hiring is not built on the server yet). */
export function addMercenary({ state }: Ctx, name: string, wage: number, morale = 70): Unit {
  const unit: Unit = {
    id: state.nextEntityId++,
    name,
    kind: { type: 'mercenary' },
    stats: { max_hp: 60, max_mp: 0, attack: 6, defense: 6, accuracy: 4, evasion: 2 },
    hp: 60,
    status: 'ready',
    morale,
    wage,
  };
  state.units.push(unit);
  return unit;
}

/**
 * Dev/test shortcut for the server's midnight settlement: pay wages front to back, then feed; the
 * ones left out lose morale (unpaid −15, starved −10, both summed), the rest gain 5. At 0 a unit
 * deserts. Events come in the server's order: `upkeep_settled`, morale changes, `unit_deserted`.
 */
export function settleUpkeep({ state }: Ctx): boolean {
  if (state.units.length === 0) return false;
  let gold = state.supplies.gold;
  let food = state.supplies.food;
  let wagePaid = 0;
  let foodUsed = 0;
  const unpaid: number[] = [];
  const starving: number[] = [];
  const changes: { unit: Unit; delta: number; reason: string }[] = [];
  for (const u of state.units) {
    const wage = u.wage ?? 0;
    const wageOk = wage <= gold;
    if (wageOk) {
      gold -= wage;
      wagePaid += wage;
    } else unpaid.push(u.id);
    const need = foodOf(u);
    const fed = need <= food;
    if (fed) {
      food -= need;
      foodUsed += need;
    } else starving.push(u.id);
    const delta = wageOk && fed ? 5 : (wageOk ? 0 : -15) + (fed ? 0 : -10);
    changes.push({ unit: u, delta, reason: !wageOk ? 'unpaid' : !fed ? 'starved' : 'upkeep' });
  }
  state.supplies = { gold, food };
  confirm(
    state,
    {
      kind: 'upkeep_settled',
      payload: { wage_paid: wagePaid, food_used: foodUsed, unpaid, starving },
    },
    '일일 정산을 마쳤다.',
  );
  const deserters: Unit[] = [];
  for (const { unit, delta, reason } of changes) {
    unit.morale = Math.min(100, Math.max(0, (unit.morale ?? 70) + delta));
    confirm(
      state,
      {
        kind: 'unit_morale_changed',
        payload: { unit_id: unit.id, morale: unit.morale, delta, reason },
      },
      `${unit.name}의 사기가 ${delta >= 0 ? '+' : ''}${delta} 변했다. (${unit.morale})`,
    );
    if (unit.morale === 0) deserters.push(unit);
  }
  for (const unit of deserters) {
    state.units = state.units.filter((u) => u !== unit);
    confirm(
      state,
      { kind: 'unit_deserted', payload: { unit_id: unit.id, name: unit.name } },
      `${withObject(unit.name)} 더는 견디지 못하고 부대를 떠났다.`,
    );
  }
  return true;
}
