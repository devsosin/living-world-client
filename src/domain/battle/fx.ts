import type { EntityId } from '../types';
import type { FrameEvent } from './types';

/** One-shot effect sheets of the battle field (`manifest.fx`, design/25). */
export type FxId = 'fx_hit' | 'fx_heal' | 'fx_fireball' | 'fx_arrow' | 'fx_tame' | 'fx_tame_fail';

/**
 * Skills that have their own effect over the target, by server skill id. Other skills show only their number.
 * `fx_arrow` (bow shots) is not here: the arrow skill's id may not appear in client source (D-035, secrecy.test).
 */
const SKILL_FX: Readonly<Record<string, FxId>> = { fireball: 'fx_fireball' };

/** The effect of a tame verdict, drawn where the target stood. */
export const tameFx = (success: boolean): FxId => (success ? 'fx_tame' : 'fx_tame_fail');

/**
 * The effect a confirmed event earns over its target, or null: a hit, a heal, or a skill with its own
 * art. Tame attempts are not here (the target may already have left the frame; see `tameFlash`).
 */
export function eventFx(e: FrameEvent): { target: EntityId; id: FxId } | null {
  switch (e.type) {
    case 'attacked':
      return e.hit ? { target: e.target, id: 'fx_hit' } : null;
    case 'healed':
      return { target: e.target, id: 'fx_heal' };
    case 'skill_used':
    case 'unit_skill_used': {
      const id = SKILL_FX[e.skill];
      return id && e.target !== undefined ? { target: e.target, id } : null;
    }
    default:
      return null;
  }
}
