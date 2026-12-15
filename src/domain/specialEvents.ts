import type { ItemDef } from './items';
import type { EventKind, WorldEvent } from './events';

/** How long a highlight card stays before it folds into the log (the player can tap it away sooner). */
export const SPECIAL_SHOW_MS = 3500;
/** Folding animation of the card into its log line. */
export const SPECIAL_COLLAPSE_MS = 400;
/** Cards waiting behind the current one beyond this count are shown shorter. */
export const FAST_QUEUE_THRESHOLD = 3;
export const SPECIAL_FAST_SHOW_MS = 2000;

/** Rarities that make a drop worth a card. Unknown values are not (the server may add some). */
const RARE_OR_ABOVE: readonly string[] = ['rare', 'epic', 'legendary'];

type ItemRarity = Pick<ItemDef, 'id' | 'rarity'>;

/** Show time of the current card given how many cards wait behind it. */
export function specialShowMs(waiting: number): number {
  return waiting > FAST_QUEUE_THRESHOLD ? SPECIAL_FAST_SHOW_MS : SPECIAL_SHOW_MS;
}

/**
 * Notable events (D-001): growth, discoveries, boss/rare loot and world encounters. Everything else
 * (moves, routine battle lines, faction news) stays a plain log line. `items` is the snapshot
 * catalog, the only place a drop's rarity is known.
 */
export function isSpecialEvent(event: WorldEvent, items: readonly ItemRarity[] = []): boolean {
  switch (event.kind) {
    case 'unit_skill_unlocked':
    case 'skill_discovered':
    case 'skill_learned':
    case 'starting_weapon_chosen':
    case 'class_chosen':
    case 'class_advanced':
    case 'dungeon_cleared':
    case 'world_event_started':
      return true;
    case 'place_discovered':
      return event.payload.place.kind === 'dungeon';
    case 'encounter_started':
      return event.payload.source === 'npc';
    case 'item_gained': {
      const { item, source } = event.payload;
      if (source === 'shop') return false;
      if (source === 'boss') return true;
      const rarity = items.find((i) => i.id === item)?.rarity;
      return rarity !== undefined && RARE_OR_ABOVE.includes(rarity);
    }
    default:
      return false;
  }
}

const ICONS: Partial<Record<EventKind, string>> = {
  skill_discovered: '✨',
  skill_learned: '💡',
  skill_seen: '👁',
  unit_skill_unlocked: '📖',
  starting_weapon_chosen: '⚔️',
  class_chosen: '🎖️',
  class_advanced: '🌟',
  place_discovered: '🕳️',
  dungeon_cleared: '🏆',
  item_gained: '💎',
  world_event_started: '🔔',
  encounter_started: '👤',
};

export const specialIcon = (kind: EventKind): string => ICONS[kind] ?? '✨';
