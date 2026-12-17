import type { ActionDraft } from '@/domain/actions';
import { MockWorld } from './mockWorld';

function setup() {
  const world = new MockWorld({ now: () => 1_000_000 });
  let n = 0;
  const send = (draft: ActionDraft) =>
    world.submit({
      ...draft,
      expected_state_version: world.snapshot().state_version,
      idempotency_key: `k${n++}`,
    });
  world.setProgress(4, 500);
  return { world, send };
}

describe('mock allocate_unit_stat', () => {
  it('spends one point of a hired unit, finally, and confirms it as an event', () => {
    const { world, send } = setup();
    expect(
      send({ action_id: 'recruit_mercenary', target_id: 'shield_soldier' }).body,
    ).toMatchObject({
      status: 'accepted',
    });
    const before = world.snapshot().army.units[0]!;
    expect(before.unspent_points).toBe(4);
    expect(world.snapshot().available_actions).toContain('allocate_unit_stat');
    const res = send({
      action_id: 'allocate_unit_stat',
      target_id: String(before.id),
      choice_id: 'vit',
    });
    expect(res.body).toMatchObject({ status: 'accepted' });
    const after = world.snapshot().army.units[0]!;
    expect(after.unspent_points).toBe(3);
    expect(after.allocated?.vit).toBe(1);
  });

  it('refuses an unknown unit with TARGET_NOT_FOUND', () => {
    const { send } = setup();
    expect(
      send({ action_id: 'allocate_unit_stat', target_id: '999', choice_id: 'vit' }).body,
    ).toMatchObject({
      status: 'rejected',
      code: 'TARGET_NOT_FOUND',
    });
  });
});
