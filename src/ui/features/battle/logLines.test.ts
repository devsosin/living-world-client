import { lineText, type BattleFrame, type BattleStartInfo } from '@/domain/battle';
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

describe('enemy skills (CLT-107)', () => {
  const frame = (skill: string): BattleFrame => ({
    battle_id: 1,
    tick: 7,
    units: [],
    events: [{ type: 'skill_used', unit: 2, skill, target: 1 }],
  });

  it('notes the first sighting of an unnamed enemy skill once, never its id', () => {
    const first = describeFrame(start, frame('shadow_claw'));
    expect(first[0]!.text).toBe('적 1 스킬 알 수 없는 스킬 → 나 (처음 보는 기술)');
    const again = describeFrame(
      start,
      frame('shadow_claw'),
      undefined,
      undefined,
      new Set(['shadow_claw']),
    );
    expect(again[0]!.text).toBe('적 1 스킬 알 수 없는 스킬 → 나');
  });

  it('uses the name the server gave and adds no note', () => {
    const skills = [{ id: 'shadow_claw', name: '그림자 발톱' }];
    expect(describeFrame(start, frame('shadow_claw'), undefined, skills)[0]!.text).toBe(
      '적 1 스킬 그림자 발톱 → 나',
    );
  });

  it('names an earlier line once skill_seen delivers the name', () => {
    const [line] = describeFrame(start, frame('shadow_claw'));
    expect(lineText(line!, [{ id: 'shadow_claw', name: '그림자 발톱' }])).toBe(
      '적 1 스킬 그림자 발톱 → 나 (처음 보는 기술)',
    );
  });
});
