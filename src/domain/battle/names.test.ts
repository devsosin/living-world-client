import { battleNames } from './names';
import type { BattleStartInfo } from './types';

const start: BattleStartInfo = {
  battle_id: 8,
  map: { width: 48, height: 32 },
  tick_ms: 200,
  max_ticks: 150,
  units: [
    { id: 1, side: 'allied', is_player: true, max_hp: 100, max_mp: 40 },
    {
      id: 5,
      side: 'allied',
      is_player: false,
      max_hp: 40,
      max_mp: 0,
      appearance: { mercenary: true },
    },
    {
      id: 9,
      side: 'allied',
      is_player: false,
      max_hp: 66,
      max_mp: 0,
      appearance: { species: 'wolf' },
      level: 3,
    },
    {
      id: 1000001,
      side: 'hostile',
      is_player: false,
      max_hp: 70,
      max_mp: 0,
      appearance: { species: 'orc_scout' },
    },
    {
      id: 1000002,
      side: 'hostile',
      is_player: false,
      max_hp: 70,
      max_mp: 0,
      appearance: { species: 'orc_scout' },
    },
    { id: 1000003, side: 'hostile', is_player: false, max_hp: 30, max_mp: 0 },
  ],
};

describe('battleNames', () => {
  it('uses the character, army and species names and numbers equal names', () => {
    const names = battleNames(start, {
      playerName: '리아',
      army: [
        { id: 5, name: '검사 한' },
        { id: 9, name: '늑대' },
      ],
    });
    expect([...names.values()]).toEqual([
      '리아',
      '검사 한',
      '늑대',
      '오크 정찰병 1',
      '오크 정찰병 2',
      '적',
    ]);
  });

  it('falls back to the look hints without army data, and "나" without a character name', () => {
    const names = battleNames(start);
    expect(names.get(1)).toBe('나');
    expect(names.get(5)).toBe('용병');
    expect(names.get(9)).toBe('늑대');
  });
});
