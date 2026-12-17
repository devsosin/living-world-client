import { specialActions } from '@/domain/specialActions';
import { decodeSnapshot } from '@/infrastructure/http/decode';
import { decodeEvent, decodeServerMessage } from '@/infrastructure/realtime/decode';
import { MockWorld } from '../mockWorld';
import { discoveryFixtures as fx } from './index';

describe('auto-discovery contract (server fixtures, PR #267)', () => {
  it('both events decode as confirmed events', () => {
    for (const body of [fx.eventHint, fx.eventOffered]) {
      expect(decodeEvent(body)).not.toBeNull();
      expect(decodeServerMessage(JSON.stringify(body)).type).toBe('event');
    }
  });

  it('every special action fixture offers an action the client knows how to send', () => {
    for (const list of [fx.trailReached, fx.entranceArrived, fx.hidden]) {
      for (const a of list) expect(typeof a.action_id).toBe('string');
    }
  });

  it('the mock snapshot lists special actions only while there are items, and lists their action_id', () => {
    const world = new MockWorld();
    expect(specialActions(world.snapshot())).toEqual([]);
    world.offerSpecialAction(fx.hidden[0] as never);
    const snap = decodeSnapshot(JSON.parse(JSON.stringify(world.snapshot())));
    expect(specialActions(snap)).toHaveLength(1);
    expect(snap.available_actions).toContain('investigate_sign');
  });

  it('offering does not bump state_version, only seq', () => {
    const world = new MockWorld();
    const before = world.snapshot();
    world.offerSpecialAction(fx.trailReached[0] as never);
    const after = world.snapshot();
    expect(after.seq).toBe(before.seq + 1);
    expect(after.state_version).toBe(before.state_version);
  });

  it('the mock hint and sign copy the server shapes (no gauge values, only step and bearing)', () => {
    const world = new MockWorld();
    world.advanceDiscovery();
    expect(world.snapshot().exploration).toEqual(fx.hintStep1);
    world.advanceDiscovery();
    expect(world.snapshot().exploration).toEqual(fx.hintStep2);
    world.advanceDiscovery();
    expect(world.snapshot()).not.toHaveProperty('exploration');
    expect(world.snapshot().nearby!.entries.some((e) => e.tier === 'sign' && e.id === 'rm_9')).toBe(
      true,
    );
  });
});
