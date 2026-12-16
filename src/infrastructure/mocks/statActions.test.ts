import type { ActionDraft } from '@/domain/actions';
import { decodeSnapshot } from '@/infrastructure/http/decode';
import { decodeEvent } from '@/infrastructure/realtime/decode';
import { MockWorld } from './mockWorld';

function setup() {
  const world = new MockWorld();
  let n = 0;
  const act = (draft: ActionDraft) =>
    world.submit({
      ...draft,
      expected_state_version: world.snapshot().state_version,
      idempotency_key: `k-${(n += 1)}`,
    }).body;
  return { world, act };
}

describe('mock stat system (design/33)', () => {
  it('starts with four stats that reproduce the legacy values and 3 unspent points', () => {
    const { character: c } = setup().world.snapshot();
    expect(c.base_stats?.map((s) => s.id)).toEqual(['str', 'vit', 'agi', 'int']);
    for (const s of c.base_stats ?? []) {
      expect(s.total).toBe(s.base + s.growth + s.allocated + s.trained);
    }
    expect(c.unspent_points).toBe(3);
    // Every attribute value is the sum of its parts (or cut by its cap).
    for (const a of c.attributes ?? []) {
      expect(a.parts.reduce((x, p) => x + p.value, 0)).toBe(a.value);
    }
    const attack = c.attributes?.find((a) => a.id === 'attack');
    expect(attack?.value).toBe(c.stats.attack + 2);
    expect(attack?.parts.map((p) => p.source)).toEqual(['stat', 'gear']);
  });

  it('allocate_stat spends points, raises the stat and the attributes, and logs the event', () => {
    const { world, act } = setup();
    const before = world.snapshot().character;
    expect(world.snapshot().available_actions).toContain('allocate_stat');
    expect(act({ action_id: 'allocate_stat', target_id: 'str', amount: 2 }).status).toBe(
      'accepted',
    );
    const after = world.snapshot().character;
    expect(after.unspent_points).toBe(1);
    expect(after.base_stats?.find((s) => s.id === 'str')).toMatchObject({ allocated: 2 });
    expect(after.stats.attack).toBe(before.stats.attack + 2);
    expect(world.events.at(-1)).toMatchObject({
      kind: 'stat_allocated',
      payload: { stat: 'str', amount: 2, total: 14, unspent_points: 1 },
    });
  });

  it('refuses unknown stats, too many points, zero and battle', () => {
    const { world, act } = setup();
    expect(act({ action_id: 'allocate_stat', target_id: 'luck' })).toMatchObject({
      code: 'INVALID_ACTION',
    });
    expect(act({ action_id: 'allocate_stat', target_id: 'str', amount: 4 })).toMatchObject({
      code: 'NO_UNSPENT_POINTS',
    });
    expect(act({ action_id: 'allocate_stat', target_id: 'str', amount: 0 })).toMatchObject({
      code: 'INVALID_ACTION',
    });
    world['ctx'].state.encounter = { kind: 'monster' } as never;
    expect(act({ action_id: 'allocate_stat', target_id: 'str' })).toMatchObject({
      code: 'IN_BATTLE',
    });
    expect(world.snapshot().available_actions).not.toContain('allocate_stat');
  });

  it('offers nothing to allocate once the points are spent', () => {
    const { world, act } = setup();
    act({ action_id: 'allocate_stat', target_id: 'vit', amount: 3 });
    expect(world.snapshot().available_actions).not.toContain('allocate_stat');
  });

  it('several levels at once give one event and stop at the cap of 999', () => {
    const { world } = setup();
    expect(world.gainLevels(30)).toBe(true);
    const c = world.snapshot().character;
    expect([c.level, c.unspent_points]).toEqual([34, 33]);
    expect(world.events.at(-1)).toMatchObject({
      kind: 'stat_points_gained',
      payload: { amount: 30, from_level: 4, to_level: 34 },
    });
    expect(world.gainLevels(5000)).toBe(true);
    const top = world.snapshot().character;
    expect([top.level, top.unspent_points]).toEqual([999, 998]);
    expect(world.gainLevels(1)).toBe(false);
  });

  it('the snapshot and the events survive the decoders', () => {
    const { world, act } = setup();
    act({ action_id: 'allocate_stat', target_id: 'agi' });
    world.gainLevels(2);
    const snap = decodeSnapshot(JSON.parse(JSON.stringify(world.snapshot())));
    expect(snap.character.attributes?.length).toBeGreaterThan(5);
    for (const e of world.events.slice(-2)) {
      expect(decodeEvent(JSON.parse(JSON.stringify(e)))).not.toBeNull();
    }
  });
});

describe('snapshot decoder: stats', () => {
  interface Wire {
    character: {
      base_stats: unknown[] | undefined;
      stats: unknown;
      attributes: unknown;
      training: unknown;
      passives?: unknown;
      effective_stats: { attack: number };
    };
  }
  const base = () => JSON.parse(JSON.stringify(setup().world.snapshot())) as Wire;

  it('drops malformed entries one by one and keeps absent fields absent', () => {
    const body = base();
    body.character.base_stats?.push({ id: 'broken' });
    body.character.training = [{ stat: 'str' }];
    delete body.character.passives;
    const c = decodeSnapshot(body).character;
    expect(c.base_stats).toHaveLength(4);
    expect(c.training).toEqual([]);
    expect(c.passives).toBeUndefined();
  });

  it('reads a `stats` list as the base stats and rebuilds the legacy object from effective_stats', () => {
    const body = base();
    body.character.stats = body.character.base_stats;
    delete body.character.base_stats;
    const c = decodeSnapshot(body).character;
    expect(c.base_stats?.map((s) => s.id)).toEqual(['str', 'vit', 'agi', 'int']);
    expect(c.stats.attack).toBe(body.character.effective_stats.attack);
  });

  it('rejects a non-list', () => {
    const body = base();
    body.character.attributes = 5;
    expect(() => decodeSnapshot(body)).toThrow();
  });
});

describe('mock level fields', () => {
  it('sends the cap and the exp thresholds, and moves them with the levels', () => {
    const { world } = setup();
    const c = world.snapshot().character;
    expect([c.level_cap, c.exp_level_start, c.exp_next_level]).toEqual([999, 452, 805]);
    world.gainLevels(5000);
    const top = world.snapshot().character;
    expect(top.level).toBe(999);
    expect(top.exp_level_start).toBe(132_634_532);
    expect(top.exp_next_level).toBeNull();
    expect(top.exp).toBeGreaterThanOrEqual(132_634_532);
  });
});
