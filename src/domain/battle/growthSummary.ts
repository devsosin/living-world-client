import type { WorldEvent } from '../events';
import type { Stats } from '../stats';
import type { BattleId } from './types';

/** What one tamed monster got from a battle, merged from the server's growth events. */
export interface UnitGrowthRow {
  unitId: number;
  xp?: { amount: number; capped: boolean };
  levelUp?: { from: number; to: number; stats: Stats };
  /** Ids of signature skills unlocked in this battle. */
  skills: string[];
  bond?: { delta: number; bond: number };
}

/**
 * Growth of the army after one battle. The server settles it right after the fight, so the events
 * that count are the growth events logged after that battle's `battle_started`. Display only:
 * every number is the server's. Units keep the order they first appear in.
 */
export function battleGrowth(events: readonly WorldEvent[], battleId: BattleId): UnitGrowthRow[] {
  const started = events.findLast(
    (e) => e.kind === 'battle_started' && e.payload.battle_id === battleId,
  );
  if (!started) return [];
  const rows = new Map<number, UnitGrowthRow>();
  const row = (id: number): UnitGrowthRow => {
    let r = rows.get(id);
    if (!r) rows.set(id, (r = { unitId: id, skills: [] }));
    return r;
  };
  for (const e of events) {
    if (e.seq <= started.seq) continue;
    switch (e.kind) {
      case 'unit_xp_gained': {
        const r = row(e.payload.unit_id);
        r.xp = { amount: (r.xp?.amount ?? 0) + e.payload.amount, capped: e.payload.capped };
        break;
      }
      case 'unit_level_up': {
        const r = row(e.payload.unit_id);
        r.levelUp = {
          from: r.levelUp?.from ?? e.payload.from,
          to: e.payload.to,
          stats: e.payload.stats,
        };
        break;
      }
      case 'unit_skill_unlocked':
        row(e.payload.unit_id).skills.push(e.payload.skill);
        break;
      case 'bond_changed': {
        const r = row(e.payload.unit_id);
        r.bond = { delta: (r.bond?.delta ?? 0) + e.payload.delta, bond: e.payload.bond };
        break;
      }
    }
  }
  return [...rows.values()];
}
