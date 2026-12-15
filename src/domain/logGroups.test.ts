import type { WorldEvent } from './events';
import { battleSummaryText, groupLog, type LogRow } from './logGroups';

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
