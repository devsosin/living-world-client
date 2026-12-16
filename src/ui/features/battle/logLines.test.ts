import { type BattleFrame, type BattleStartInfo } from '@/domain/battle';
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

const frame = (events: BattleFrame['events']): BattleFrame => ({
  battle_id: 1,
  tick: 5,
  units: [],
  events,
});

it('writes no line per skill: the bubble and the floating number say it (#283)', () => {
  const lines = describeFrame(
    start,
    frame([
      { type: 'skill_used', unit: 1, skill: 'fireball', target: 2, damage: 12 },
      { type: 'skill_used', unit: 1, skill: 'guard' },
      { type: 'unit_skill_used', unit: 2, skill: 'pack_hunt', tick: 5 },
    ]),
  );
  expect(lines).toEqual([]);
});

it('keeps the result lines (defeat, taming)', () => {
  const lines = describeFrame(
    start,
    frame([
      { type: 'skill_used', unit: 1, skill: 'fireball', target: 2, damage: 12 },
      { type: 'defeated', unit: 2 },
      { type: 'tame_attempted', unit: 1, target: 2, success: false },
    ]),
  );
  expect(lines.map((l) => l.text)).toEqual(['적 1 쓰러짐', '나 → 적 1 포획 실패']);
});
