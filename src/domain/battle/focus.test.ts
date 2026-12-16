import { BattleFocus, MAX_SKILL_BUBBLES, pickTop } from './focus';
import type { BattleStartInfo, BattleUnitInfo } from './types';

const unit = (id: number, side: 'allied' | 'hostile', extra: Partial<BattleUnitInfo> = {}) =>
  ({ id, side, is_player: false, max_hp: 10, max_mp: 0, ...extra }) as BattleUnitInfo;
const fight = (units: BattleUnitInfo[]): BattleStartInfo => ({
  battle_id: 1,
  map: { width: 100, height: 60 },
  tick_ms: 200,
  max_ticks: 100,
  units,
});

describe('pickTop', () => {
  it('keeps the best ranks, newest first within a rank, in the original order', () => {
    const items = [
      { n: 'a', r: 2 },
      { n: 'b', r: 0 },
      { n: 'c', r: 2 },
      { n: 'd', r: 2 },
      { n: 'e', r: null },
    ];
    expect(pickTop(items, (x) => x.r, 3).map((x) => x.n)).toEqual(['b', 'c', 'd']);
    expect(pickTop(items, (x) => x.r, 9).map((x) => x.n)).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('BattleFocus in a 200 v 200 fight (#new)', () => {
  const units = [
    unit(1, 'allied', { is_player: true }),
    ...Array.from({ length: 199 }, (_, i) => unit(10 + i, 'allied')),
    ...Array.from({ length: 199 }, (_, i) => unit(1000 + i, 'hostile')),
    unit(2000, 'hostile', { variant: { rarity: 'rare', traits: [] } as never }),
  ];
  const focus = new BattleFocus(fight(units));

  it('lets the player, a notable enemy and nearby allies speak; nobody else', () => {
    expect(focus.crowd).toBe(true);
    const me: [number, number] = [20, 30];
    expect(focus.bubbleRank(1, me, me)).toBe(0);
    expect(focus.bubbleRank(2000, [90, 5], me)).toBe(1);
    expect(focus.bubbleRank(10, [25, 30], me)).toBe(2);
    expect(focus.bubbleRank(11, [80, 30], me)).toBeNull();
    expect(focus.bubbleRank(1000, [22, 30], me)).toBeNull();
  });

  it('never shows more bubbles than the cap, the player first', () => {
    const me: [number, number] = [20, 30];
    const bubbles = [...Array.from({ length: 40 }, (_, i) => ({ unit: 10 + i })), { unit: 1 }];
    const shown = pickTop(
      bubbles,
      (b) => focus.bubbleRank(b.unit, [21, 30], b.unit === 1 ? [21, 30] : me),
      MAX_SKILL_BUBBLES,
    );
    expect(shown).toHaveLength(MAX_SKILL_BUBBLES);
    expect(shown.some((b) => b.unit === 1)).toBe(true);
  });

  it('ranks numbers: player, crit/skill, heal, hit; no misses in a crowd', () => {
    expect(focus.popRank(1, 'hit')).toBe(0);
    expect(focus.popRank(1000, 'crit')).toBe(1);
    expect(focus.popRank(1000, 'heal')).toBe(2);
    expect(focus.popRank(1000, 'hit')).toBe(3);
    expect(focus.popRank(1000, 'miss')).toBeNull();
  });
});

it('a small fight shows everyone, misses included', () => {
  const f = new BattleFocus(fight([unit(1, 'allied', { is_player: true }), unit(2, 'hostile')]));
  expect(f.crowd).toBe(false);
  expect(f.bubbleRank(2, [50, 50], [0, 0])).toBe(3);
  expect(f.popRank(2, 'miss')).toBe(0);
});
