import type { ActionId } from './actions';
import {
  cooldownLeft,
  dungeonControls,
  dungeonMapView,
  entryView,
  formatGameSpan,
  isRetryChoice,
  lastOutcome,
  roomKindLabel,
  runLog,
  summaryView,
  type DungeonOutcome,
} from './dungeonView';
import type { WorldEvent } from './events';
import type { DungeonRun } from './places';

const run = (over: Partial<DungeonRun> = {}): DungeonRun => ({
  dungeon_id: 'abandoned_mine',
  name: '폐광',
  status: 'active',
  current_room: { id: 'room_2', kind: 'trap', text: '바닥에 가는 줄이 걸려 있다.' },
  cleared_rooms: ['room_1'],
  rest_used: false,
  next_choices: [{ room_id: 'room_3a', kind: 'unknown', label: '왼쪽 갱도: 희미한 기척' }],
  ...over,
});
const ev = (seq: number, body: object, text = ''): WorldEvent =>
  ({ seq, state_version: seq, text, ...body }) as WorldEvent;

describe('dungeonView', () => {
  it('labels room kinds and treats unknown ones as 알 수 없음', () => {
    expect(roomKindLabel('combat')).toBe('전투');
    expect(roomKindLabel('boss')).toBe('우두머리');
    expect(roomKindLabel('something_new')).toBe('알 수 없음');
  });

  it('formats game spans in days and hours', () => {
    expect(formatGameSpan(172800)).toBe('게임 2일');
    expect(formatGameSpan(172800 - 3600)).toBe('게임 1일 23시간');
    expect(formatGameSpan(90)).toBe('게임 2분');
  });

  it('computes the cooldown left only while it lies ahead', () => {
    expect(cooldownLeft(undefined, 10)).toBeNull();
    expect(cooldownLeft(10, 10)).toBeNull();
    expect(cooldownLeft(100, 40)).toBe(60);
  });

  it('entry confirm says a fight starts, warns below the recommended level, shows the cooldown', () => {
    const open = entryView({ dungeon_id: 'a', name: '폐광', recommended_level: 2 }, 3, 0);
    expect(open.lines.join(' ')).toContain('전투가 시작');
    expect(open.levelWarning).toBeNull();
    expect(open.cooldown).toBeNull();
    const closed = entryView(
      { dungeon_id: 'b', name: '늪지 동굴', recommended_level: 3, cooldown_until_seconds: 172800 },
      1,
      0,
    );
    expect(closed.levelWarning).toContain('권장 레벨(3)');
    expect(closed.cooldown).toBe('재입장까지 게임 2일');
  });

  it('builds the room line and spots the retry card', () => {
    const r = run({
      current_room: { id: 'room_1', kind: 'combat', text: '길을 막아선다.' },
      cleared_rooms: [],
      next_choices: [{ room_id: 'room_1', kind: 'combat', label: '다시 맞선다' }],
    });
    expect(dungeonMapView(r).steps).toEqual([
      { id: 'room_1', state: 'current', kind: 'combat', done: false },
    ]);
    expect(isRetryChoice(r, r.next_choices[0]!)).toBe(true);
    expect(isRetryChoice(run(), run().next_choices[0]!)).toBe(false);
  });

  it('draws a resolved current room once (the server lists it in cleared_rooms too)', () => {
    const r = run({ cleared_rooms: ['room_1', 'room_2'] });
    expect(dungeonMapView(r).steps).toEqual([
      { id: 'room_1', state: 'cleared' },
      { id: 'room_2', state: 'current', kind: 'trap', done: true },
    ]);
  });

  it('follows available_actions for every control', () => {
    const all: ActionId[] = ['choose_room', 'resolve_trap', 'use_rest_room', 'leave_dungeon'];
    expect(dungeonControls(run(), all)).toMatchObject({ canResolveTrap: true, canRest: false });
    expect(dungeonControls(run(), [])).toMatchObject({ canChoose: false, canLeave: false });
    const rest = run({ current_room: { id: 'r', kind: 'rest', text: '' } });
    expect(dungeonControls(rest, all).canRest).toBe(true);
    expect(dungeonControls({ ...rest, rest_used: true }, all)).toMatchObject({
      canRest: true,
      restSpent: true,
    });
    expect(dungeonControls({ ...rest, rest_used: true }, ['choose_room']).canRest).toBe(false);
  });

  it('logs only the current run, with dungeon loot lines', () => {
    const events = [
      ev(1, { kind: 'dungeon_entered', payload: { dungeon_id: 'a', name: 'a' } }),
      ev(2, {
        kind: 'dungeon_room_entered',
        payload: { room: { id: 'x', kind: 'rest', text: '옛 방' } },
      }),
      ev(3, { kind: 'dungeon_left', payload: { dungeon_id: 'a' } }),
      ev(4, { kind: 'dungeon_entered', payload: { dungeon_id: 'a', name: 'a' } }),
      ev(5, {
        kind: 'dungeon_room_entered',
        payload: { room: { id: 'r', kind: 'trap', text: '줄이 있다.' } },
      }),
      ev(
        6,
        { kind: 'dungeon_room_resolved', payload: { room: 'r', result: 'trap_disarmed' } },
        '함정을 풀었다.',
      ),
      ev(7, { kind: 'item_gained', payload: { item: 'bone', count: 2, source: 'dungeon_room' } }),
      ev(8, { kind: 'item_gained', payload: { item: 'bone', count: 9, source: 'battle' } }),
    ];
    expect(runLog(events).map((l) => l.text)).toEqual([
      '줄이 있다.',
      '함정을 풀었다.',
      expect.stringContaining('2'),
    ]);
  });

  it('finds the outcome only until the next entry', () => {
    const cleared = ev(5, { kind: 'dungeon_cleared', payload: { dungeon_id: 'a', rewards: [] } });
    expect(lastOutcome([cleared])).toBe(cleared);
    expect(
      lastOutcome([
        cleared,
        ev(6, { kind: 'dungeon_entered', payload: { dungeon_id: 'a', name: 'a' } }),
      ]),
    ).toBeNull();
  });

  it('summarises a clear with cooldown and a failure without', () => {
    const cleared = ev(5, {
      kind: 'dungeon_cleared',
      payload: {
        dungeon_id: 'a',
        rewards: [],
        summary: {
          rooms_cleared: 6,
          exp: 410,
          gold: 38,
          items: [{ item: 'bone', count: 3 }],
          skill_changes: [{ skill: 'scouting', from: 1, to: 2 }],
          cooldown_until_seconds: 172800,
        },
      },
    }) as DungeonOutcome;
    const v = summaryView(cleared, 0);
    expect(v.cleared).toBe(true);
    expect(v.rows.map((r) => r.value)).toEqual(['6개', '+410', '+38']);
    expect(v.skills[0]).toContain('1 → 2');
    expect(v.cooldown).toBe('재입장까지 게임 2일');
    expect(summaryView(cleared, 200000).cooldown).toBe('다시 입장할 수 있습니다.');
    const failed = ev(6, {
      kind: 'dungeon_failed',
      payload: {
        dungeon_id: 'a',
        summary: { rooms_cleared: 2, exp: 36, gold: 9, items: [], skill_changes: [] },
      },
    }) as DungeonOutcome;
    expect(summaryView(failed, 0)).toMatchObject({ cleared: false, cooldown: null });
  });

  it('falls back to rewards when a clear carries no summary', () => {
    const old = ev(5, {
      kind: 'dungeon_cleared',
      payload: { dungeon_id: 'a', rewards: [{ item: 'miner_pick', count: 1 }] },
    }) as DungeonOutcome;
    const v = summaryView(old, 0);
    expect(v.rows).toEqual([]);
    expect(v.items).toHaveLength(1);
  });
});
