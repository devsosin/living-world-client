import type { WorldEvent } from './events';
import {
  battleSummaryText,
  tradeSummaryText,
  groupLog,
  growthSummaryText,
  upkeepSummaryText,
  type LogRow,
} from './logGroups';

let seq = 0;
const ev = (kind: string, payload: unknown = {}, text = kind): WorldEvent =>
  ({ seq: ++seq, state_version: seq, text, kind, payload }) as unknown as WorldEvent;

const start = (id: number, species: string[]) =>
  ev('battle_started', {
    battle_id: id,
    map: { width: 48, height: 32 },
    tick_ms: 200,
    max_ticks: 150,
    units: [
      { id: 1, side: 'allied', is_player: true, max_hp: 10, max_mp: 0 },
      ...species.map((s, i) => ({
        id: 100 + i,
        side: 'hostile',
        is_player: false,
        max_hp: 5,
        max_mp: 0,
        appearance: { species: s },
      })),
    ],
  });
const end = (id: number, extra: object = {}) =>
  ev(
    'battle_ended',
    {
      battle_id: id,
      tick: 12,
      result: { type: 'victory', experience: 45, gold: 0, drops: ['bone', 'wolf_pelt'] },
      tamed: [],
      ...extra,
    },
    '늑대를 쓰러뜨렸다.',
  );

const battleRows = (rows: LogRow[]) => rows.filter((r) => r.type === 'battle');

describe('groupLog', () => {
  it('folds encounter, start, end and plain loot of one battle into one row', () => {
    seq = 0;
    const log = [
      ev('move_started'),
      ev('encounter_started', { encounter: {} }),
      start(7, ['wolf', 'wolf', 'wolf']),
      end(7),
      ev('item_gained', { item: 'bone', count: 1 }),
      ev('item_gained', { item: 'wolf_pelt', count: 1 }),
      ev('move_started'),
    ];
    const rows = groupLog(log);
    expect(rows.map((r) => r.type)).toEqual(['event', 'battle', 'event']);
    const row = battleRows(rows)[0]!;
    expect(row.type === 'battle' && row.loot).toHaveLength(2);
    expect(battleSummaryText(row as Extract<LogRow, { type: 'battle' }>)).toBe(
      '늑대 3마리 격파 · 12틱 · 경험치 +45 · 전리품 2',
    );
  });

  it('keeps special loot as its own row and does not fold loot of a later move', () => {
    seq = 0;
    const rare = ev('item_gained', { item: 'rare_sword', count: 1 });
    const rows = groupLog(
      [start(1, ['wolf']), end(1), rare, ev('move_started'), ev('item_gained', { item: 'x' })],
      (e) => e === rare,
    );
    expect(rows.map((r) => r.type)).toEqual(['battle', 'event', 'event', 'event']);
  });

  it('shows a running battle as an open row without an end', () => {
    seq = 0;
    const rows = groupLog([start(2, ['wolf'])]);
    const row = rows[0] as Extract<LogRow, { type: 'battle' }>;
    expect(row.ended).toBeNull();
    expect(battleSummaryText(row)).toBe('늑대 1마리와 전투 중');
  });

  it('does not fold an end of an unknown battle', () => {
    seq = 0;
    expect(groupLog([end(9)]).map((r) => r.type)).toEqual(['event']);
  });
});

describe('growth runs', () => {
  const xp = (unit: number) =>
    ev('unit_xp_gained', { unit_id: unit, amount: 5, xp: 5, level: 1, capped: false });
  const lvl = (unit: number) => ev('unit_level_up', { unit_id: unit, from: 1, to: 2, stats: {} });
  const bond = (unit: number, delta: number) =>
    ev('bond_changed', { unit_id: unit, delta, bond: 3, reason: 'battle_won' });

  it('folds a battle’s growth into one row and keeps the signature unlock as its own line', () => {
    seq = 0;
    const unlock = ev('unit_skill_unlocked', { unit_id: 2, skill: 's' });
    const log = [
      start(1, ['wolf']),
      end(1),
      xp(2),
      xp(3),
      lvl(2),
      unlock,
      lvl(3),
      bond(2, 1),
      bond(3, 1),
    ];
    const rows = groupLog(log, (e) => e === unlock);
    expect(rows.map((r) => r.type)).toEqual(['battle', 'growth', 'event']);
    const g = rows[1] as Extract<LogRow, { type: 'growth' }>;
    expect(g.events).toHaveLength(6);
    expect(growthSummaryText(g.events)).toBe('부대 성장: 2명 레벨업 · 경험치 2명 · 유대 +2 ×2');
  });

  it('a different event ends the run; a lone growth event stays a plain line', () => {
    seq = 0;
    const rows = groupLog([xp(2), ev('move_started'), xp(2), xp(3)]);
    expect(rows.map((r) => r.type)).toEqual(['event', 'event', 'growth']);
  });
});

describe('trade rows (CLT-109)', () => {
  const trade = (kind: string, gold: number) =>
    ev('shop_traded', { kind, gold_change: gold }, `${kind} ${gold}`);
  it('folds consecutive trades into one row and summarizes them', () => {
    const a = trade('buy', -30);
    const b = trade('sell', 12);
    const c = trade('sell_bulk', 40);
    const rows = groupLog([ev('moved'), a, b, ev('moved'), c]);
    const trades = rows.filter((r) => r.type === 'trade');
    expect(trades).toHaveLength(2);
    const first = trades[0]!;
    expect(first.type === 'trade' && first.events).toEqual([a, b]);
    expect(tradeSummaryText([a, b] as never)).toBe('상점 거래: 구매 1 · 판매 1 · 골드 -18 G');
    expect(rows.some((r) => r.type === 'event' && r.event.kind === 'shop_traded')).toBe(false);
  });
});

describe('upkeep settlement grouping (CLT-50)', () => {
  const settled = () =>
    ev('upkeep_settled', { wage_paid: 5, food_used: 3, unpaid: [7], starving: [] }, '정산');
  const morale = (id: number, delta: number, reason: string) =>
    ev('unit_morale_changed', { unit_id: id, morale: 50, delta, reason });

  it('folds morale and fed/starved bond changes into one row; desertion stays its own line', () => {
    seq = 0;
    const log = [
      settled(),
      morale(7, -15, 'unpaid'),
      morale(8, 5, 'upkeep'),
      ev('bond_changed', { unit_id: 8, delta: 1, bond: 5, reason: 'fed' }),
      ev('unit_deserted', { unit_id: 7, name: '방패병' }),
      ev('narration'),
    ];
    const rows = groupLog(log);
    expect(rows.map((r) => r.type)).toEqual(['upkeep', 'event', 'event']);
    const up = rows[0]!;
    expect(up.type === 'upkeep' && up.events).toHaveLength(3);
  });

  it('battle morale changes do not join a settlement', () => {
    seq = 0;
    const rows = groupLog([settled(), morale(7, 3, 'battle_won')]);
    expect(rows.map((r) => r.type)).toEqual(['upkeep', 'event']);
  });

  it('summarises wages, food, trouble and morale deltas', () => {
    seq = 0;
    const rows = groupLog([
      settled(),
      morale(7, -15, 'unpaid'),
      morale(8, 5, 'upkeep'),
      morale(9, 5, 'upkeep'),
    ]);
    const r = rows[0]!;
    expect(r.type === 'upkeep' && upkeepSummaryText(r.settled, r.events)).toBe(
      '일일 정산: 급여 5 G · 식량 3 · 체불 1명 · 사기 +5 ×2 -15 ×1',
    );
  });
});
