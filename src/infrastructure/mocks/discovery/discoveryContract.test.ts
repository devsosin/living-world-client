import { decodeSnapshot } from '@/infrastructure/http/decode';
import { decodeEvent, decodeServerMessage } from '@/infrastructure/realtime/decode';
import { MockWorld } from '../mockWorld';
import { discoveryFixtures as fx } from './index';

describe('auto-discovery contract (server fixtures, PR #267)', () => {
  it('the offered event decodes as confirmed events', () => {
    expect(decodeEvent(fx.eventOffered)).not.toBeNull();
    expect(decodeServerMessage(JSON.stringify(fx.eventOffered)).type).toBe('event');
  });

  it('every special action fixture offers an action the client knows how to send', () => {
    for (const list of [fx.trailReached, fx.entranceArrived, fx.hidden]) {
      for (const a of list) expect(typeof a.action_id).toBe('string');
    }
  });

  it('the mock snapshot carries special_actions only while there are items, and lists their action_id', () => {
    const world = new MockWorld();
    expect(world.snapshot()).not.toHaveProperty('special_actions');
    world.offerSpecialAction(fx.hidden[0] as never);
    const snap = decodeSnapshot(JSON.parse(JSON.stringify(world.snapshot())));
    expect(snap.special_actions).toHaveLength(1);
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
});
