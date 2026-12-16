import { ACTION_IDS, ERROR_STATUS, type ActionDraft } from '@/domain/actions';
import type { Character } from '@/domain/character';
import { decodeRejected, decodeSnapshot } from '@/infrastructure/http/decode';
import { decodeEvent, decodeServerMessage } from '@/infrastructure/realtime/decode';
import { MockWorld } from '../mockWorld';

// Fixtures are copied from server `crates/protocol/fixtures/phase2/` (server PR #157).
const files = import.meta.glob('./fixtures/*.json', { eager: true, import: 'default' }) as Record<
  string,
  Record<string, unknown> & unknown
>;
const byPrefix = (prefix: string) =>
  Object.entries(files)
    .filter(([path]) => path.split('/').pop()!.startsWith(prefix))
    .map(([path, body]) => [path.split('/').pop()!.replace('.json', ''), body] as const);

const FORBIDDEN = ['threshold', 'discovery', 'unlock_condition', 'discover_when'];
const json = (v: unknown) => JSON.stringify(v);

describe('PHASE 2 contract (server fixtures)', () => {
  it('has the whole fixture set', () => {
    expect(byPrefix('action_').length).toBe(19);
    expect(byPrefix('rejected_').length).toBe(15);
    expect(byPrefix('event_').length).toBeGreaterThanOrEqual(27);
  });

  it.each(byPrefix('action_'))('%s is a known action request', (_name, body) => {
    const req = body as unknown as ActionDraft & { expected_state_version: number };
    expect(ACTION_IDS).toContain(req.action_id);
    expect(typeof req.expected_state_version).toBe('number');
  });

  it.each(byPrefix('rejected_'))('%s decodes with a mapped status', (_name, body) => {
    const err = decodeRejected(body);
    expect(err).not.toBeNull();
    expect(err!.code in ERROR_STATUS).toBe(true);
    expect(ERROR_STATUS[err!.code]).toBe(err!.code === 'ITEM_NOT_FOUND' ? 404 : 422);
  });

  it.each(byPrefix('event_'))('%s decodes as a confirmed event', (_name, body) => {
    const event = decodeEvent(body);
    expect(event).not.toBeNull();
    expect(decodeServerMessage(json(body)).type).toBe('event');
  });

  it('ignores an event kind it does not know', () => {
    const msg = decodeServerMessage(
      json({ seq: 1, state_version: 2, text: '?', kind: 'brand_new_kind', payload: {} }),
    );
    expect(msg.type).toBe('ignored');
  });

  it('keeps the PHASE 2 character, army and top-level fragments on a snapshot', () => {
    const base = new MockWorld().snapshot();
    const snap = decodeSnapshot({
      ...base,
      character: files['./fixtures/character_warrior_equipped.json'],
      army: files['./fixtures/army.json'],
      catalog: files['./fixtures/catalog.json'],
      pending_loot: files['./fixtures/pending_loot.json'],
      places: files['./fixtures/places.json'],
      dungeon: files['./fixtures/dungeon_active.json'],
      dungeon_entrances: files['./fixtures/dungeon_entrances.json'],
      shop: files['./fixtures/shop.json'],
      tavern: files['./fixtures/tavern.json'],
    });
    expect(snap.character.job).toBe('warrior');
    expect(snap.character.equipment?.armor).toBe('leather_armor');
    expect(snap.character.effective_stats?.attack).toBe(16);
    expect(snap.character.skill_progress?.[1]).toEqual({ skill: 'scouting', mastery: 5 });
    expect(snap.army.units[0]?.morale).toBe(55);
    expect(snap.army.slots_cap).toBe(4);
    expect(snap.catalog?.items).toHaveLength(4);
    expect(snap.pending_loot?.[0]?.gained_seq).toBe(212);
    expect(snap.dungeon?.current_room.kind).toBe('trap');
    expect(snap.shop?.sell_rate).toBe(0.4);
    expect(snap.tavern?.candidates[0]?.signing_fee).toBe(60);
    expect(snap.places?.trails[0]?.hint?.bearing).toBe('ne');
  });

  it.each([
    'character_before_starting_weapon',
    'character_bow_start',
    'character_class_selectable',
    'character_class_option',
  ])('reads %s as a character', (name) => {
    const c = files[`./fixtures/${name}.json`] as unknown as Character;
    const snap = decodeSnapshot({ ...new MockWorld().snapshot(), character: c });
    expect(snap.character.job).toBe(c.job);
  });

  it('an old PHASE 1 snapshot (no PHASE 2 fields) still decodes', () => {
    const snap = new MockWorld().snapshot();
    const old = { ...snap } as Record<string, unknown>;
    for (const k of ['catalog', 'pending_loot', 'dungeon', 'dungeon_entrances', 'shop'])
      delete old[k];
    expect(() => decodeSnapshot(old)).not.toThrow();
  });

  it('a malformed PHASE 2 block is a decode error', () => {
    expect(() =>
      decodeSnapshot({ ...new MockWorld().snapshot(), catalog: { items: 1 } }),
    ).toThrow();
  });

  it('no fixture carries a discovery condition (D-035)', () => {
    for (const [name, body] of Object.entries(files)) {
      for (const key of FORBIDDEN) expect(json(body), `${name} ${key}`).not.toContain(`"${key}"`);
    }
  });
});
