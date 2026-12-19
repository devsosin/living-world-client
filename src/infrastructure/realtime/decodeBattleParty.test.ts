import { decodeBattleEnd, decodeFrame } from './decodeBattle';

const base = {
  battle_id: 9,
  tick: 40,
  result: { type: 'victory', experience: 5, gold: 1, drops: [] },
};

describe('decodeBattleEnd party', () => {
  it('keeps a joint result summary and my reward', () => {
    const end = decodeBattleEnd({
      ...base,
      party: {
        sharers: 4,
        contributions: [{ character: 1, damage_dealt: 9, damage_taken: 2, participated: true }],
        my_reward: { experience: 3, gold: 1, drops: ['wolf_pelt'] },
      },
    });
    expect(end?.party).toEqual({
      sharers: 4,
      contributions: [{ character: 1, damage_dealt: 9, damage_taken: 2, participated: true }],
      my_reward: { experience: 3, gold: 1, drops: ['wolf_pelt'] },
    });
  });

  it('leaves it out for a one-player fight and drops a malformed one without losing the result', () => {
    expect(decodeBattleEnd(base)?.party).toBeUndefined();
    const bad = decodeBattleEnd({ ...base, party: { sharers: 'x', contributions: [] } });
    expect(bad).not.toBeNull();
    expect(bad?.party).toBeUndefined();
  });

  it('keeps every member outcome and reward, and drops an unknown outcome', () => {
    const end = decodeBattleEnd({
      ...base,
      party: {
        sharers: 2,
        contributions: [
          {
            character: 1,
            damage_dealt: 9,
            damage_taken: 2,
            participated: true,
            outcome: 'won',
            reward: { experience: 3, gold: 1, drops: ['wolf_pelt'] },
          },
          {
            character: 2,
            damage_dealt: 0,
            damage_taken: 5,
            participated: false,
            outcome: 'asleep',
          },
        ],
      },
    });
    const [a, b] = end!.party!.contributions;
    expect(a).toMatchObject({ outcome: 'won', reward: { experience: 3, gold: 1 } });
    expect(b).not.toHaveProperty('outcome');
    expect(b).not.toHaveProperty('reward');
  });
});

describe('decodeFrame autopilot', () => {
  const unit = (id: number, extra: object = {}) => ({
    id,
    pos: [1, 1],
    hp: 5,
    mp: 0,
    state: 'idle',
    ...extra,
  });
  it('keeps the autopilot flag only when it is true', () => {
    const f = decodeFrame({
      battle_id: 1,
      tick: 1,
      units: [unit(1, { autopilot: true }), unit(2), unit(3, { autopilot: 'yes' })],
    });
    expect(f?.units.map((u) => u.autopilot)).toEqual([true, undefined, undefined]);
  });
});
