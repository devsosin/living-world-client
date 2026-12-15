import type { DungeonRoom } from '@/domain/places';
import type { MockResponse } from '../idempotency';
import { accept, confirm, reject, type Ctx } from '../worldState';
import { grantItem } from './itemActions';

export const DUNGEON_ID = 'abandoned_mine';
const DUNGEON_NAME = '폐광';
const ENTRANCE_LEVEL = 2;
/** Real server: 48 game hours; the mock keeps the same number. */
const COOLDOWN_SECONDS = 172800;
const REST_HEAL = 30;

interface Node {
  room: DungeonRoom;
  next: { room_id: string; kind: string; label: string }[];
}

const ROOMS: Record<string, Node> = {
  room_1: {
    room: { id: 'room_1', kind: 'corridor', text: '낡은 갱도 입구. 바닥에 레일이 깔려 있다.' },
    next: [{ room_id: 'room_2', kind: 'trap', label: '안쪽 갱도' }],
  },
  room_2: {
    room: { id: 'room_2', kind: 'trap', text: '바닥에 가는 줄이 걸려 있다.' },
    next: [
      { room_id: 'room_3a', kind: 'unknown', label: '왼쪽 갱도: 희미한 기척' },
      { room_id: 'room_3b', kind: 'unknown', label: '오른쪽 갱도: 물소리' },
    ],
  },
  room_3a: {
    room: { id: 'room_3a', kind: 'rest', text: '갱목 사이에 쉬어 갈 만한 공터가 있다.' },
    next: [{ room_id: 'room_4', kind: 'unknown', label: '깊은 곳: 서늘한 바람' }],
  },
  room_3b: {
    room: { id: 'room_3b', kind: 'treasure', text: '물가에 낡은 궤짝이 놓여 있다.' },
    next: [{ room_id: 'room_4', kind: 'unknown', label: '깊은 곳: 서늘한 바람' }],
  },
  room_4: {
    room: { id: 'room_4', kind: 'boss', text: '갱도 끝에서 무언가 몸을 일으킨다.' },
    next: [],
  },
};

export const inDungeon = ({ state }: Ctx) => state.p2.dungeon?.status === 'active';

function view(id: string, cleared: string[], restUsed: boolean) {
  const node = ROOMS[id]!;
  return {
    current_room: node.room,
    next_choices: node.next,
    cleared_rooms: cleared,
    rest_used: restUsed,
  };
}

export function enterDungeon(ctx: Ctx, id: string | undefined): MockResponse {
  const { state } = ctx;
  if (inDungeon(ctx)) return reject(state, 'ALREADY_IN_DUNGEON', '이미 던전 안에 있다.');
  if (id !== DUNGEON_ID) return reject(state, 'TARGET_NOT_FOUND', '그런 던전은 알려져 있지 않다.');
  if ((state.p2.cooldowns[id] ?? 0) > ctx.gameSeconds()) {
    return reject(state, 'DUNGEON_COOLDOWN', '아직 입구가 닫혀 있다.');
  }
  if (state.character.level < ENTRANCE_LEVEL) {
    return reject(state, 'LEVEL_TOO_LOW', `레벨 ${ENTRANCE_LEVEL}부터 들어갈 수 있다.`);
  }
  state.p2.trapResolved = false;
  state.p2.dungeon = {
    dungeon_id: id,
    name: DUNGEON_NAME,
    status: 'active',
    ...view('room_1', [], false),
  };
  confirm(
    state,
    { kind: 'dungeon_entered', payload: { dungeon_id: id, name: DUNGEON_NAME } },
    `${DUNGEON_NAME}에 들어섰다.`,
  );
  return accept(state, null, 0);
}

export function chooseRoom(ctx: Ctx, roomId: string | undefined): MockResponse {
  const { state } = ctx;
  const run = state.p2.dungeon;
  if (!run || run.status !== 'active') return reject(state, 'NOT_IN_DUNGEON', '던전 안이 아니다.');
  const blocked = run.current_room.kind === 'trap' && !state.p2.trapResolved;
  if (blocked || !run.next_choices.some((c) => c.room_id === roomId)) {
    return reject(state, 'ROOM_NOT_AVAILABLE', '그 방으로 갈 수 없다.');
  }
  const cleared = [...run.cleared_rooms, run.current_room.id];
  const next = ROOMS[roomId!]!;
  state.p2.dungeon = { ...run, ...view(next.room.id, cleared, run.rest_used) };
  confirm(state, { kind: 'dungeon_room_entered', payload: { room: next.room } }, next.room.text);
  if (next.room.kind === 'treasure') {
    confirm(
      state,
      { kind: 'dungeon_room_resolved', payload: { room: next.room.id, result: 'treasure_found' } },
      '궤짝을 열었다.',
    );
    state.character.gold += 25;
  }
  if (next.room.kind === 'boss') {
    // The boss fight is a battle screen (CLT-103); the mock resolves it as a win right away.
    confirm(
      state,
      { kind: 'dungeon_room_resolved', payload: { room: next.room.id, result: 'boss_defeated' } },
      '우두머리를 쓰러뜨렸다.',
    );
    clearDungeon(ctx);
  }
  return accept(state, null, 0);
}

function clearDungeon(ctx: Ctx): void {
  const { state } = ctx;
  const run = state.p2.dungeon!;
  const rewards = [{ item: 'miner_pick', count: 1 }];
  const cooldown = ctx.gameSeconds() + COOLDOWN_SECONDS;
  const summary = {
    rooms_cleared: run.cleared_rooms.length + 1,
    exp: 410,
    gold: 25,
    items: [{ item: 'bone', count: 3 }, ...rewards],
    skill_changes: [{ skill: 'scouting', from: 1, to: 2 }],
    cooldown_until_seconds: cooldown,
  };
  confirm(
    state,
    { kind: 'dungeon_cleared', payload: { dungeon_id: run.dungeon_id, rewards, summary } },
    `${run.name}을 정복했다.`,
  );
  for (const r of rewards) grantItem(state, r.item, r.count, 'dungeon');
  state.p2.cooldowns[run.dungeon_id] = cooldown;
  state.p2.dungeon = null;
}

export function resolveTrap({ state }: Ctx, choice: string | undefined): MockResponse {
  const run = state.p2.dungeon;
  if (!run || run.status !== 'active') return reject(state, 'NOT_IN_DUNGEON', '던전 안이 아니다.');
  if (
    run.current_room.kind !== 'trap' ||
    state.p2.trapResolved ||
    (choice !== 'attempt' && choice !== 'ignore')
  ) {
    return reject(state, 'INVALID_ACTION', '지금은 함정을 다룰 수 없다.');
  }
  state.p2.trapResolved = true;
  const hurt = choice === 'attempt' ? 0 : 5;
  state.character.hp = Math.max(1, state.character.hp - hurt);
  confirm(
    state,
    {
      kind: 'dungeon_room_resolved',
      payload: {
        room: run.current_room.id,
        result: choice === 'attempt' ? 'trap_disarmed' : 'trap_ignored',
      },
    },
    choice === 'attempt' ? '함정을 풀었다.' : '함정을 피해 지나갔다.',
  );
  return accept(state, null, 0);
}

export function restInRoom({ state }: Ctx): MockResponse {
  const run = state.p2.dungeon;
  if (!run || run.status !== 'active') return reject(state, 'NOT_IN_DUNGEON', '던전 안이 아니다.');
  if (run.current_room.kind !== 'rest' || run.rest_used) {
    return reject(state, 'ROOM_NOT_AVAILABLE', '쉴 수 없다.');
  }
  const max = (state.character.effective_stats ?? state.character.stats).max_hp;
  state.character.hp = Math.min(max, state.character.hp + REST_HEAL);
  state.p2.dungeon = { ...run, rest_used: true };
  confirm(
    state,
    { kind: 'dungeon_room_resolved', payload: { room: run.current_room.id, result: 'rested' } },
    '잠시 숨을 골랐다.',
  );
  return accept(state, null, 0);
}

export function leaveDungeon(ctx: Ctx): MockResponse {
  const { state } = ctx;
  const run = state.p2.dungeon;
  if (!run || run.status !== 'active') return reject(state, 'NOT_IN_DUNGEON', '던전 안이 아니다.');
  state.p2.dungeon = null;
  confirm(
    state,
    { kind: 'dungeon_left', payload: { dungeon_id: run.dungeon_id } },
    `${run.name}에서 물러났다.`,
  );
  return accept(state, null, 0);
}

export function entrances(ctx: Ctx) {
  const until = ctx.state.p2.cooldowns[DUNGEON_ID];
  return [
    {
      dungeon_id: DUNGEON_ID,
      name: DUNGEON_NAME,
      recommended_level: ENTRANCE_LEVEL,
      ...(until && until > ctx.gameSeconds() ? { cooldown_until_seconds: until } : {}),
    },
  ];
}
