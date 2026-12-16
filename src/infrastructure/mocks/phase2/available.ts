import type { ActionId } from '@/domain/actions';
import type { WorldState } from '../worldState';
import { dialogueActions } from './dialogue';
import { tavernActions } from './tavernActions';

/**
 * PHASE 2 actions on offer. Item actions need a bag item/equipment; the shop needs the gate;
 * class actions only exist while the server lists `class_options` (hidden until unlocked).
 */
export function phase2Actions(s: WorldState): ActionId[] {
  const c = s.character;
  const out: ActionId[] = [];
  // While travelling the mock offers none of them (PHASE 0/1 expectations stay as they were).
  if (s.movement) return out;
  if (!c.starting_weapon_chosen) out.push('choose_starting_weapon');
  out.push(...dialogueActions({ state: s, gameSeconds: s.clock }));
  if (c.class_options?.length || s.p2.offers.length)
    out.push(c.job === 'adventurer' ? 'choose_class' : 'advance_class');
  if (s.p2.pendingLoot.length) out.push('claim_loot');
  const bag = c.inventory.stacks;
  if (bag.length) out.push('discard_item');
  if (bag.length && !s.movement) out.push('equip_item', 'use_item');
  if (Object.values(c.equipment ?? {}).some(Boolean)) out.push('unequip_item');
  const run = s.p2.dungeon;
  if (run) {
    out.push('choose_room');
    if (run.current_room.kind === 'trap' && !s.p2.trapResolved) out.push('resolve_trap');
    if (run.current_room.kind === 'rest' && !run.rest_used) out.push('use_rest_room');
    return out;
  }
  if (!s.movement && c.position.type === 'at_node' && c.position.location === 'gate') {
    out.push('buy_item', 'sell_item', 'sell_bulk', 'enter_dungeon');
  }
  out.push(...tavernActions(s));
  return out;
}
