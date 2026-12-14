import type { WorldEvent } from './events';
import {
  FAST_QUEUE_THRESHOLD,
  isSpecialEvent,
  SPECIAL_FAST_SHOW_MS,
  SPECIAL_SHOW_MS,
  specialShowMs,
} from './specialEvents';

const ev = (body: object): WorldEvent => ({ seq: 1, text: 't', ...body }) as WorldEvent;
const place = (kind: string) =>
  ev({
    kind: 'place_discovered',
    payload: { place: { id: 'p', name: 'n', kind, point: { x: 0, y: 0 } } },
  });
const gained = (item: string, source?: string) =>
  ev({ kind: 'item_gained', payload: { item, count: 1, source } });
const items = [
  { id: 'herb', rarity: 'common' },
  { id: 'blade', rarity: 'rare' },
  { id: 'odd', rarity: 'mythic' },
  { id: 'plain' },
];

describe('isSpecialEvent', () => {
  it.each(['skill_discovered', 'class_chosen', 'class_advanced', 'dungeon_cleared'])(
    '%s is special',
    (kind) => expect(isSpecialEvent(ev({ kind, payload: {} }))).toBe(true),
  );

  it('starting weapon and world events are special', () => {
    expect(isSpecialEvent(ev({ kind: 'starting_weapon_chosen', payload: { weapon: 'w' } }))).toBe(
      true,
    );
    expect(isSpecialEvent(ev({ kind: 'world_event_started', payload: {} }))).toBe(true);
  });

  it('only a discovered dungeon counts among places', () => {
    expect(isSpecialEvent(place('dungeon'))).toBe(true);
    expect(isSpecialEvent(place('ruin'))).toBe(false);
  });

  it('only an NPC encounter counts, not a monster one', () => {
    const enc = (source?: string) =>
      ev({ kind: 'encounter_started', payload: { encounter: { id: 'e' }, source } });
    expect(isSpecialEvent(enc('npc'))).toBe(true);
    expect(isSpecialEvent(enc('noticed'))).toBe(false);
    expect(isSpecialEvent(enc())).toBe(false);
  });

  it('drops are special by catalog rarity (rare and up) or a boss source', () => {
    expect(isSpecialEvent(gained('blade'), items)).toBe(true);
    expect(isSpecialEvent(gained('herb'), items)).toBe(false);
    expect(isSpecialEvent(gained('plain'), items)).toBe(false);
    expect(isSpecialEvent(gained('odd'), items)).toBe(false);
    expect(isSpecialEvent(gained('unknown'), items)).toBe(false);
    expect(isSpecialEvent(gained('herb', 'boss'), items)).toBe(true);
  });

  it('buying a rare item in a shop is not a notable drop', () => {
    expect(isSpecialEvent(gained('blade', 'shop'), items)).toBe(false);
  });

  it.each([
    ['move_started', {}],
    ['battle_ended', {}],
    ['war_report', {}],
    ['territory_changed', {}],
    ['narration', {}],
    ['skill_mastery_up', {}],
  ])('%s stays an ordinary line', (kind, payload) => {
    expect(isSpecialEvent(ev({ kind, payload }))).toBe(false);
  });
});

describe('specialShowMs', () => {
  it('shows a card for the full time unless many wait behind it', () => {
    expect(specialShowMs(0)).toBe(SPECIAL_SHOW_MS);
    expect(specialShowMs(FAST_QUEUE_THRESHOLD)).toBe(SPECIAL_SHOW_MS);
    expect(specialShowMs(FAST_QUEUE_THRESHOLD + 1)).toBe(SPECIAL_FAST_SHOW_MS);
  });
});
