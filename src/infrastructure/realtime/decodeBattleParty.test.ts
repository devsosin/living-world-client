import { decodeBattleEnd } from './decodeBattle';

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
});
