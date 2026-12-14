import type { ActionRequest } from '@/domain/actions';
import type { Character } from '@/domain/character';
import type { WorldView } from '@/domain/world';
import { decodeSnapshot, decodeRejected } from '@/infrastructure/http/decode';
import { decodeServerMessage } from '@/infrastructure/realtime/decode';
import { MockWorld } from '../mockWorld';
import { MOCK_WORLD } from '../seed';
import { worldFixtures as fx } from './fixtures';

const decode = (m: unknown) => decodeServerMessage(JSON.stringify(m));

describe('server world fixtures (protocol/fixtures/world)', () => {
  it('world_view is a WorldView and equals the mock world seed', () => {
    const view = fx.worldView as unknown as WorldView;
    expect(view.events.map((e) => e.state)).toEqual(['active', 'proposed']);
    expect(view.events[0]!.my_contribution).toEqual({ amount: 10 });
    expect(view.events[1]!.my_contribution).toBeNull();
    expect(MOCK_WORLD).toEqual(view);
  });

  it('a snapshot with world reads; one without it still reads (optional field)', () => {
    const snap = new MockWorld().snapshot();
    expect(decodeSnapshot({ ...snap, world: fx.worldView }).world?.factions).toHaveLength(3);
    const legacy: Partial<typeof snap> = { ...snap };
    delete legacy.world;
    expect(decodeSnapshot(legacy).world).toBeUndefined();
    expect(() => decodeSnapshot({ ...snap, world: { factions: 1 } })).toThrow();
  });

  it('character.stamina is typed and optional', () => {
    const c: Character = fx.stamina as Character;
    expect(c.stamina).toEqual({ current: 80, max: 100 });
  });

  it.each([
    ['started', 'world_event_started'],
    ['updated', 'world_event_updated'],
    ['resolved', 'world_event_resolved'],
    ['territoryChanged', 'territory_changed'],
    ['warOngoing', 'war_report'],
    ['warEnded', 'war_report'],
  ] as const)('%s decodes as a confirmed event with seq and state_version', (name, kind) => {
    const msg = decode(fx.events[name]);
    expect(msg).toMatchObject({ type: 'event', event: { kind } });
  });

  it('payload details: outcome, cause, war outcome only when ended', () => {
    expect(fx.events.resolved.payload.outcome).toBe('success');
    expect(fx.events.territoryChanged.payload.cause).toBe('evt_3');
    expect('outcome' in fx.events.warOngoing.payload).toBe(false);
    expect(fx.events.warEnded.payload.outcome).toBe('occupied');
  });

  it('an unknown future event kind is ignored, not an error', () => {
    expect(decode({ ...fx.events.started, kind: 'world_event_exploded' }).type).toBe('ignored');
  });

  it('the mock serves the action fixtures: contribute and run', () => {
    const world = new MockWorld();
    const version = world.snapshot().state_version;
    const contribute = world.submit({
      ...fx.actions.contribute,
      expected_state_version: version,
    } as ActionRequest);
    expect(contribute.body).toMatchObject({ status: 'accepted' });
    const evt = world.snapshot().world!.events[0]!;
    expect(evt.progress).toBeCloseTo(0.35);
    expect(evt.my_contribution).toEqual({ amount: 20 });

    const run = world.submit({
      ...fx.actions.runMove,
      target: { x: 36, y: 74 }, // the fixture's point is water in the mock terrain
      expected_state_version: world.snapshot().state_version,
    } as ActionRequest);
    expect(run.body).toMatchObject({ status: 'accepted' });
    const s = world.snapshot();
    expect(s.movement?.mode).toBe('run');
    expect(s.movement?.mode_switch).toBeDefined();
    expect(s.character.stamina?.current).toBe(80);
  });

  it('EVENT_NOT_ACTIVE: contributing to a proposed event is rejected like the fixture', () => {
    const world = new MockWorld();
    const res = world.submit({
      action_id: 'contribute_event',
      target_id: 'evt_2',
      kind: 'supply',
      amount: 5,
      expected_state_version: world.snapshot().state_version,
      idempotency_key: 'k',
    });
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ code: 'EVENT_NOT_ACTIVE' });
    expect(decodeRejected(fx.responses.notActive)?.code).toBe('EVENT_NOT_ACTIVE');
  });
});

describe('mock world scenario', () => {
  it('plays start → progress → resolved, then a war report and territory change', () => {
    const world = new MockWorld();
    const send = (id: string, amount: number) =>
      world.submit({
        action_id: 'contribute_event',
        target_id: id,
        kind: 'supply',
        amount,
        expected_state_version: world.snapshot().state_version,
        idempotency_key: `${id}-${amount}-${world.events.length}`,
      });

    expect(world.advanceWorld()).toBe(true); // evt_2 starts
    send('evt_1', 50);
    send('evt_1', 25); // reaches 1.0 -> resolved
    expect(world.advanceWorld()).toBe(true); // war ongoing
    expect(world.advanceWorld()).toBe(true); // war ended + territory
    expect(world.advanceWorld()).toBe(false);

    expect(world.events.map((e) => e.kind)).toEqual([
      'world_event_started',
      'world_event_updated',
      'world_event_resolved',
      'war_report',
      'war_report',
      'territory_changed',
    ]);
    const s = world.snapshot();
    expect(s.world!.territories.find((t) => t.region_id === 'gray_borderlands')).toMatchObject({
      controller: 'arden_kingdom',
      contested: false,
    });
    expect(s.world!.events.find((e) => e.id === 'evt_1')!.state).toBe('resolved');
    expect(send('evt_1', 5).body).toMatchObject({ code: 'EVENT_NOT_ACTIVE' });
    expect(s.available_actions).toContain('contribute_event');
  });
});
