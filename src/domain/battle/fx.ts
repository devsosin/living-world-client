import type { EntityId } from '../types';
import { attackRangeOf, DEFAULT_ATTACK_RANGE, type BattleUnitInfo, type FrameEvent } from './types';

/** One-shot effect sheets of the battle field (`manifest.fx`, design/25). */
export type FxId = 'fx_hit' | 'fx_heal' | 'fx_fireball' | 'fx_arrow' | 'fx_tame' | 'fx_tame_fail';

/** Weapon family whose ranged attacks fly an arrow. */
const BOW_FAMILY = 'bow';

/**
 * Skills that have their own effect over the target, by server skill id. Other skills show only their number.
 * Arrows are not keyed on a skill id (D-035: undiscovered skill ids stay out of client source, see
 * `secrecy.test.ts`): they follow the shooter's weapon family and attack range, see `firesArrows`.
 */
const SKILL_FX: Readonly<Record<string, FxId>> = { fireball: 'fx_fireball' };

/** Looks a battle unit up by id (the start info); undefined for an unknown unit. */
export type UnitLookup = (
  id: EntityId,
) => Pick<BattleUnitInfo, 'appearance' | 'attack_range'> | undefined;

/** A unit that shoots: a bow-family weapon equipped and a range beyond melee (basic attacks and bow skills alike). */
export function firesArrows(unit: ReturnType<UnitLookup>): boolean {
  return unit?.appearance?.weapon_type === BOW_FAMILY && attackRangeOf(unit) > DEFAULT_ATTACK_RANGE;
}

/** The effect of a tame verdict, drawn where the target stood. */
export const tameFx = (success: boolean): FxId => (success ? 'fx_tame' : 'fx_tame_fail');

/**
 * The effects a confirmed event earns over its target: a hit spark, a heal glow, a skill with its own art,
 * and an arrow for any ranged attack of a bow wielder (hit or miss). Tame attempts are not here (the target
 * may already have left the frame; see `tameFlash`).
 */
export function eventFx(e: FrameEvent, unitOf: UnitLookup): { target: EntityId; id: FxId }[] {
  switch (e.type) {
    case 'attacked': {
      const out: { target: EntityId; id: FxId }[] = [];
      if (firesArrows(unitOf(e.attacker))) out.push({ target: e.target, id: 'fx_arrow' });
      if (e.hit) out.push({ target: e.target, id: 'fx_hit' });
      return out;
    }
    case 'healed':
      return [{ target: e.target, id: 'fx_heal' }];
    case 'skill_used':
    case 'unit_skill_used': {
      if (e.target === undefined) return [];
      const id = SKILL_FX[e.skill] ?? (firesArrows(unitOf(e.unit)) ? 'fx_arrow' : undefined);
      return id ? [{ target: e.target, id }] : [];
    }
    default:
      return [];
  }
}
