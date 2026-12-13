import type { BattleFrame, BattleStartInfo } from '@/domain/battle';
import { describeFrame } from './logLines';

const start: BattleStartInfo = {
  battle_id: 1,
  map: { width: 10, height: 10 },
  tick_ms: 200,
  max_ticks: 100,
  units: [
    { id: 1, side: 'allied', is_player: true, max_hp: 10, max_mp: 10 },
    { id: 2, side: 'hostile', is_player: false, max_hp: 10, max_mp: 0 },
  ],
};

it('names skills in the log instead of showing their ids', () => {
  const frame: BattleFrame = {
    battle_id: 1,
    tick: 5,
    units: [],
    events: [
      { type: 'skill_used', unit: 1, skill: 'fireball', target: 2 },
      { type: 'skill_used', unit: 1, skill: 'guard' },
      { type: 'skill_used', unit: 1, skill: 'meteor_swarm' },
    ],
  };
  expect(describeFrame(start, frame).map((l) => l.text)).toEqual([
    '나 스킬 화염구 → 적 1',
    '나 스킬 방패 방어',
    '나 스킬 알 수 없는 스킬',
  ]);
});
