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
    expect(act({ action_id: 'allocate_stat', target_id: 'str' }).status).toBe('accepted');
    const after = world.snapshot().character;
    expect(after.unspent_points).toBe(2);
    expect(after.base_stats?.find((s) => s.id === 'str')).toMatchObject({ allocated: 1 });
    expect(after.stats.attack).toBe(before.stats.attack + 1);
    const event = world.events.at(-1);
    expect(event).toMatchObject({
      kind: 'stat_allocated',
      payload: { stat: 'str', unspent_points: 2 },
    });
    expect(event?.payload).not.toHaveProperty('amount');
    const attack = before.attributes?.find((a) => a.id === 'attack')?.value ?? 0;
    expect(event && 'changes' in event.payload ? event.payload.changes : []).toEqual([
      { id: 'attack', before: attack, after: attack + 1 },
    ]);
  });

  it('refuses unknown stats, an amount other than 1, no points and battle', () => {
    const { world, act } = setup();
    expect(act({ action_id: 'allocate_stat', target_id: 'luck' })).toMatchObject({
      code: 'TARGET_NOT_FOUND',
    });
    for (const amount of [0, 2, 4]) {
      expect(act({ action_id: 'allocate_stat', target_id: 'str', amount })).toMatchObject({
        code: 'INVALID_ACTION',
      });
    }
    expect(act({ action_id: 'allocate_stat', target_id: 'str', amount: 1 })).toMatchObject({
      status: 'accepted',
    });
    world['ctx'].state.encounter = { kind: 'monster' } as never;
    expect(act({ action_id: 'allocate_stat', target_id: 'str' })).toMatchObject({
      code: 'IN_BATTLE',
    });
    expect(world.snapshot().available_actions).not.toContain('allocate_stat');
  });

  it('offers nothing to allocate once the points are spent', () => {
    const { world, act } = setup();
    for (let i = 0; i < 3; i += 1) act({ action_id: 'allocate_stat', target_id: 'vit' });
    expect(world.snapshot().available_actions).not.toContain('allocate_stat');
    expect(act({ action_id: 'allocate_stat', target_id: 'vit' })).toMatchObject({
      code: 'NO_UNSPENT_POINTS',
    });
  });

  it('several levels at once give one event and stop at the cap of 999', () => {
    const { world } = setup();
    expect(world.gainLevels(30)).toBe(true);
    const c = world.snapshot().character;
    expect([c.level, c.unspent_points]).toEqual([34, 33]);
    expect(world.events.at(-1)).toMatchObject({
      kind: 'stat_points_gained',
      payload: { points: 30, unspent_points: 33 },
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
    expect(snap.character.attributes?.map((a) => a.id)).toEqual([
      'max_hp',
      'max_mp',
      'attack',
      'defense',
      'accuracy',
      'evasion',
      'crit_chance',
      'move_speed',
      'attack_speed',
    ]);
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
    expect([c.level_cap, c.exp_level_start, c.exp_next_level]).toEqual([999, 450, 800]);
    world.gainLevels(5000);
    const top = world.snapshot().character;
    expect(top.level).toBe(999);
    expect(top.exp_level_start).toBe(855_934_924);
    expect(top.exp_next_level).toBeNull();
    expect(top.exp).toBeGreaterThanOrEqual(855_934_924);
  });
});

describe('D-141 exp curve (mock copy of the server values)', () => {
  it('matches the server table', async () => {
    const { expAtLevel } = await import('./statActions');
    expect([4, 10, 11, 100, 999].map(expAtLevel)).toEqual([
      450, 4_050, 5_000, 1_097_550, 855_934_924,
    ]);
  });
});
