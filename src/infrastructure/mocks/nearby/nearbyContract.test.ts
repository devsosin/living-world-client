import { mergeEvents } from '@/domain/eventLog';
import type { WorldEvent } from '@/domain/events';
import {
  attitudeLabel,
  bearingLabel,
  nearbyKindLabel,
  replaceNearby,
  trendLabel,
  type Nearby,
} from '@/domain/nearby';
import { decodeNearby, decodeRejected, decodeSnapshot } from '@/infrastructure/http/decode';
import { decodeServerMessage } from '@/infrastructure/realtime/decode';
import { MockWorld } from '../mockWorld';
import { nearbyFixtures as fx } from './fixtures';

const decode = (m: unknown) => decodeServerMessage(JSON.stringify(m));

describe('server nearby fixtures (protocol/fixtures/nearby)', () => {
  it('nearby_view decodes with every entry; coordinates are never part of it', () => {
    const n = decodeNearby(fx.view)!;
    expect(n.entries.map((e) => e.id)).toEqual(['rm_12', 'rm_7', 'rm_20', 'loc_ruined_watchtower']);
    expect(n.entries[3]).toMatchObject({ kind: 'landmark', location_id: 'ruined_watchtower' });
    expect(n.entries[2]!.trend).toBeUndefined();
    expect(JSON.stringify(n)).not.toMatch(/"x"|"y"/);
  });

  it('a snapshot carries nearby; one without it still reads', () => {
    const snap = new MockWorld().snapshot();
    expect(decodeSnapshot({ ...snap, nearby: fx.view }).nearby?.radius_km).toBe(3.5);
    const legacy: Partial<typeof snap> = { ...snap };
    delete legacy.nearby;
    expect(decodeSnapshot(legacy).nearby).toBeUndefined();
    expect(() => decodeSnapshot({ ...snap, nearby: { entries: 'x' } })).toThrow();
  });

  it('nearby_updated is its own message: no seq, not a WorldEvent', () => {
    const msg = decode(fx.updated);
    expect(msg).toMatchObject({ type: 'nearby', nearby: { as_of_seconds: 63190200 } });
    expect(decode({ ...fx.updated, payload: { entries: [] } }).type).toBe('ignored');
  });

  it('unknown kind / attitude / bearing / trend are kept and shown as sent; bad entries dropped', () => {
    const n = decodeNearby({
      ...fx.view,
      entries: [
        { ...fx.view.entries[0], kind: 'dragon', attitude: 'curious', bearing: 'up', trend: 'x' },
        { id: 'rm_1' },
      ],
    })!;
    expect(n.entries).toHaveLength(1);
    const e = n.entries[0]!;
    expect([nearbyKindLabel(e.kind), attitudeLabel(e.attitude), bearingLabel(e.bearing)]).toEqual([
      'dragon',
      'curious',
      'up',
    ]);
    expect(trendLabel(e.trend!)).toBe('x');
    expect(bearingLabel('ne')).toBe('북동');
  });

  it('an older list never replaces a newer one', () => {
    const newer = decodeNearby(fx.updated.payload)!;
    const older: Nearby = { ...newer, as_of_seconds: newer.as_of_seconds - 600 };
    expect(replaceNearby(newer, older)).toBe(newer);
    expect(replaceNearby(older, newer)).toBe(newer);
    expect(replaceNearby(undefined, older)).toBe(older);
  });

  it.each(Object.entries(fx.narration))('narration %s decodes with seq and text', (_, e) => {
    expect(decode(e)).toMatchObject({ type: 'event', event: { kind: 'narration', seq: e.seq } });
    expect(e.payload.text).toBe(e.text);
  });

  it('narration shares the state_version of the last real change and merges by seq', () => {
    const events = fx.page.events as unknown as WorldEvent[];
    expect(new Set(events.map((e) => e.state_version)).size).toBe(1);
    const live = decode(fx.narration.progress);
    if (live.type !== 'event') throw new Error('event');
    const log = mergeEvents([events[0]!], [live.event, ...events]);
    expect(log.map((e) => e.seq)).toEqual([60, 61, 62]);
  });

  it('encounter_started keeps source and roamer_id', () => {
    const msg = decode(fx.noticed);
    expect(msg).toMatchObject({
      type: 'event',
      event: { kind: 'encounter_started', payload: { source: 'noticed', roamer_id: 'rm_12' } },
    });
  });

  it('TARGET_NOT_FOUND is a known error body', () => {
    expect(decodeRejected(fx.targetNotFound)?.code).toBe('TARGET_NOT_FOUND');
  });
});

function setup() {
  let t = 1_000_000;
  const world = new MockWorld({ now: () => t });
  let n = 0;
  const send = (draft: Record<string, unknown>) =>
    world.submit({
      ...draft,
      expected_state_version: world.snapshot().state_version,
      idempotency_key: `k${n++}`,
    } as never);
  return { world, send, advance: (s: number) => (t += s * 1000) };
}

describe('mock nearby', () => {
  it('lists what is around the start in near/far/sign order, with no coordinates', () => {
    const { world } = setup();
    const n = world.snapshot().nearby!;
    expect(n.radius_km).toBe(3.5);
    expect(n.entries.length).toBeGreaterThan(2);
    const tiers = n.entries.map((e) => e.tier);
    expect(tiers).toEqual(
      [...tiers].sort(
        (a, b) => ['near', 'far', 'sign'].indexOf(a) - ['near', 'far', 'sign'].indexOf(b),
      ),
    );
    expect(JSON.stringify(n)).not.toMatch(/"x"|"y"/);
    expect(world.nearbyUpdated().kind).toBe('nearby_updated');
  });

  it('the list changes as game time passes (entries wander)', () => {
    const { world, advance } = setup();
    const before = JSON.stringify(world.snapshot().nearby!.entries);
    advance(600); // 1 real minute = 6 game minutes... 1 h of game time at 6x
    expect(JSON.stringify(world.snapshot().nearby!.entries)).not.toBe(before);
  });

  it('approach_nearby is offered, starts a move toward the entry, and updates the list', () => {
    const { world, send } = setup();
    expect(world.snapshot().available_actions).toContain('approach_nearby');
    const target = world.snapshot().nearby!.entries[0]!;
    const res = send({ action_id: 'approach_nearby', target_id: target.id });
    expect(res.body).toMatchObject({ status: 'accepted' });
    const s = world.snapshot();
    expect(s.movement).not.toBeNull();
    expect(s.available_actions).not.toContain('approach_nearby');
  });

  it('a vanished or unknown target is TARGET_NOT_FOUND (404)', () => {
    const { world, send } = setup();
    const res = send({ action_id: 'approach_nearby', target_id: 'rm_999' });
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ code: 'TARGET_NOT_FOUND' });
    expect(world.snapshot().movement).toBeNull();
  });

  it('travel narration takes seq but never bumps state_version', () => {
    const { world, send, advance } = setup();
    send({ action_id: 'move_to_point', target: { x: 36, y: 74 } });
    const startVersion = world.snapshot().state_version;
    const seqBefore = world.events.at(-1)!.seq;
    advance(3000);
    const s = world.snapshot();
    const narr = world.events.filter((e) => e.kind === 'narration');
    expect(narr.length).toBeGreaterThan(0);
    for (const e of narr) {
      expect(e.seq).toBeGreaterThan(seqBefore);
      expect(e.state_version).toBeLessThanOrEqual(s.state_version);
    }
    // narration alone did not move the version: only move_completed did
    expect(s.state_version).toBe(startVersion + 1);
    expect(new Set(narr.map((e) => e.seq)).size).toBe(narr.length);
    const again = world.snapshot();
    expect(world.events.filter((e) => e.kind === 'narration')).toHaveLength(narr.length);
    expect(again.seq).toBe(s.seq);
  });
});
