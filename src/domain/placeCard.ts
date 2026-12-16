import { positionLabel } from './characterView';
import { talkableNpcs } from './dialogue';
import type { DungeonEntrance } from './places';
import type { WorldSnapshot } from './snapshot';

export interface PlaceCardView {
  /** Where the character stands ("아르덴 성문", "A와 B 사이", …). */
  title: string;
  /** Opens the map; shown while the server offers a move. */
  canMove: boolean;
  /** Sends `rest`; shown while the server offers it. */
  canRest: boolean;
  /** Opens the shop sheet; only where the snapshot carries a shop and the server offers buying. */
  canShop: boolean;
  /**
   * Opens the tavern sheet; wherever the snapshot carries a tavern, even when every candidate is blocked
   * (the sheet then explains why) — the server sends `tavern` only at a settlement with one.
   */
  canTavern: boolean;
  /** NPCs the server lets the player talk to now (`talk_npc` on offer and `can_talk`). */
  npcs: { npc_id: string; name: string; role: string }[];
  /** Entrances the player may try now; `closed` while on cooldown (the server still decides). */
  dungeons: (DungeonEntrance & { closed: boolean })[];
}

/**
 * The place card (design/29 2.1, 2.4): a standing character's name of place and the buttons the
 * server currently offers. `null` while moving, inside a dungeon, or when nothing could be shown.
 * Every button follows `available_actions`; the client adds no action of its own.
 */
export function placeCardView(s: WorldSnapshot): PlaceCardView | null {
  if (s.movement || s.dungeon || s.character.position.type === 'on_path') return null;
  const offered = s.available_actions;
  const dungeons = offered.includes('enter_dungeon')
    ? (s.dungeon_entrances ?? []).map((e) => ({
        ...e,
        closed: (e.cooldown_until_seconds ?? 0) > s.clock.game_time_seconds,
      }))
    : [];
  return {
    title: positionLabel(s.character.position, s.map),
    canMove: offered.includes('move_to_location') || offered.includes('move_to_point'),
    canRest: offered.includes('rest'),
    canShop: !!s.shop && offered.includes('buy_item'),
    canTavern: !!s.tavern,
    npcs: talkableNpcs(s).map(({ npc_id, name, role }) => ({ npc_id, name, role })),
    dungeons,
  };
}
