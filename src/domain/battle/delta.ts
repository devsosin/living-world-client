import type { BattleDelta, BattleFrame, BattleStartInfo, FrameUnit } from './types';
import { UNIT_STATES } from './types';

/** Positions in a delta are integers, hundredths of a map unit. */
export const DELTA_POSITION_SCALE = 100;

/**
 * The full frame a `battle_delta` stands for: `previous` with the delta's changes applied. Untouched
 * units keep their object (so a frame costs one array copy plus the changed units); the delta has
 * no `available_actions`, so the previous ones carry over. Slots outside `start.units` are ignored.
 * A unit the baseline did not have (it joined) is appended.
 */
export function applyDelta(
  start: BattleStartInfo,
  previous: BattleFrame,
  delta: BattleDelta,
): BattleFrame {
  const units: FrameUnit[] = previous.units.slice();
  const indexOf = new Map<number, number>();
  units.forEach((u, i) => indexOf.set(u.id, i));
  const idOfSlot = (slot: number) => start.units[slot]?.id;
  for (const [slot, x, y, hp, mp, code] of delta.units) {
    const id = idOfSlot(slot);
    if (id === undefined) continue;
    const i = indexOf.get(id);
    const old = i === undefined ? undefined : units[i];
    const next: FrameUnit = {
      id,
      pos: [x / DELTA_POSITION_SCALE, y / DELTA_POSITION_SCALE],
      hp,
      mp,
      cd: old?.cd ?? [],
      // A state code from a newer server is shown as idle, like an unknown state name in a frame.
      state: UNIT_STATES[code] ?? 'idle',
    };
    if (i === undefined) {
      indexOf.set(id, units.length);
      units.push(next);
    } else units[i] = next;
  }
  for (const [slot, cd] of delta.cd) {
    const id = idOfSlot(slot);
    const i = id === undefined ? undefined : indexOf.get(id);
    if (i !== undefined) units[i] = { ...units[i]!, cd };
  }
  return {
    battle_id: delta.battle_id,
    tick: delta.tick,
    units,
    events: delta.events,
    ...(previous.available_actions ? { available_actions: previous.available_actions } : {}),
  };
}
