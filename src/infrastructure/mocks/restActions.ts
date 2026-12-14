import type { MapPoint } from '@/domain/map';
import { movementMode } from '@/domain/moveMode';
import type { PauseReason } from '@/domain/rest';
import type { MockResponse } from './idempotency';
import { startPointMove, cancelPointMove } from './pointMoves';
import { MOCK_MAP } from './seed';
import { accept, confirm, reject, type Ctx } from './worldState';

/*
 * Mock stand-in for the server's rest and "stopped after a battle" rules (server PR #113/#114).
 * The numbers are the mock's own: a full recovery takes an hour of game time in a settlement and
 * two in the field. The real recovery rate is the server's.
 */
const SETTLEMENT_FULL_SECONDS = 3600;
const FIELD_FULL_SECONDS = 7200;
const MIN_REST_SECONDS = 60;

/** Whether there is anything to recover. */
export const needsRest = ({ state }: Ctx): boolean => {
  const { hp, mp, stats } = state.character;
  return hp < stats.max_hp || mp < stats.max_mp;
};

/** rest: only while standing still with HP or MP below the maximum. */
export function rest(ctx: Ctx): MockResponse {
  const { state, gameSeconds } = ctx;
  if (state.movement) return reject(state, 'INVALID_ACTION', '이동 중에는 쉴 수 없습니다.');
  if (state.encounter) return reject(state, 'INVALID_ACTION', '마주친 상대가 있어 쉴 수 없습니다.');
  if (state.rest) return reject(state, 'INVALID_ACTION', '이미 쉬고 있습니다.');
  if (!needsRest(ctx)) return reject(state, 'INVALID_ACTION', '체력과 마력이 이미 가득합니다.');
  const { hp, mp, stats } = state.character;
  const place = state.character.position.type === 'at_node' ? 'settlement' : 'field';
  const missing = Math.max((stats.max_hp - hp) / stats.max_hp, (stats.max_mp - mp) / stats.max_mp);
  const full = place === 'settlement' ? SETTLEMENT_FULL_SECONDS : FIELD_FULL_SECONDS;
  const start = gameSeconds();
  const fullAt = start + Math.max(MIN_REST_SECONDS, Math.ceil(missing * full));
  state.rest = { place, started_at_seconds: start, full_at_seconds: fullAt };
  state.restFrom = { hp, mp };
  state.pausedMove = null;
  confirm(
    state,
    {
      kind: 'rest_started',
      payload: { place, started_at_seconds: start, full_at_seconds: fullAt, hp, mp },
    },
    place === 'settlement' ? '거점에서 숨을 돌리며 쉬기 시작했다.' : '길가에 앉아 쉬기 시작했다.',
  );
  return accept(state, null, 0);
}

/** Brings HP/MP up to date and ends the rest when full (a lazy tick, like the other settle steps). */
export function settleRest({ state, gameSeconds }: Ctx): void {
  const r = state.rest;
  const from = state.restFrom;
  if (!r || !from) return;
  const { stats } = state.character;
  const share = Math.min(
    1,
    Math.max(
      0,
      (gameSeconds() - r.started_at_seconds) / (r.full_at_seconds - r.started_at_seconds),
    ),
  );
  state.character.hp = Math.floor(from.hp + (stats.max_hp - from.hp) * share);
  state.character.mp = Math.floor(from.mp + (stats.max_mp - from.mp) * share);
  if (share >= 1) endRest({ state, gameSeconds }, 'completed');
}

/** Ends the rest with the values reached so far. */
export function endRest({ state }: Ctx, reason: 'completed' | 'moved' | 'battle'): void {
  if (!state.rest) return;
  const { hp, mp } = state.character;
  state.rest = null;
  state.restFrom = null;
  confirm(
    state,
    { kind: 'rest_ended', payload: { reason, hp, mp } },
    reason === 'completed'
      ? '충분히 쉬었다. 몸이 가벼워졌다.'
      : reason === 'moved'
        ? '쉬던 것을 멈추고 길을 나섰다.'
        : '쉬던 중 싸움이 벌어졌다.',
  );
}

const PAUSE_TEXT: Record<string, string> = {
  defeat: '싸움에서 져서 성문으로 돌아왔다. 이어 갈지, 쉴지 고른다.',
  fled: '싸움에서 달아났다. 이어 갈지, 쉴지 고른다.',
  draw: '승부가 나지 않았다. 이어 갈지, 쉴지 고른다.',
  low_hp: '체력이 너무 낮아 이동을 멈췄다. 이어 갈지, 쉴지 고른다.',
};

/**
 * Dev/test shortcut for "a battle ended during a move and the server stopped it" (the mock has no
 * link from battles to the world). Needs a move in progress; a defeat brings the character back to the gate.
 */
export function pauseMove(ctx: Ctx, reason: PauseReason): boolean {
  const { state } = ctx;
  const m = state.movement;
  if (!m) return false;
  const target = m.path.points.at(-1) as MapPoint;
  const payload = { reason, ...(m.to ? { destination: m.to } : {}), target };
  const pause = { ...payload, mode: movementMode(m) };
  cancelPointMove(ctx, m);
  if (reason === 'defeat') state.character.position = { type: 'at_node', location: 'gate' };
  state.pausedMove = pause;
  confirm(state, { kind: 'move_paused', payload }, PAUSE_TEXT[reason] ?? PAUSE_TEXT.draw!);
  return true;
}

/**
 * Dev/test shortcut for "a battle was won during a move": with `continue_after_battle` on the server
 * carries on (a `move_started` with `resumed`), with it off the move just stops there (no choice offered).
 */
export function winBattleDuringMove(ctx: Ctx): boolean {
  const { state } = ctx;
  const m = state.movement;
  if (!m) return false;
  if (!state.continueAfterBattle) {
    cancelPointMove(ctx, m);
    return true;
  }
  confirm(
    state,
    { kind: 'move_started', payload: { ...m, resumed: true } },
    '싸움을 마치고 다시 길을 나선다.',
  );
  return true;
}

/** resume_move: carry on to the stopped move's target, walking or running as before. */
export function resumeMove(ctx: Ctx): MockResponse {
  const { state } = ctx;
  const paused = state.pausedMove;
  if (!paused) return reject(state, 'INVALID_ACTION', '이어 갈 이동이 없습니다.');
  const target = paused.destination
    ? (MOCK_MAP.locations.find((l) => l.id === paused.destination)?.point ?? paused.target)
    : paused.target;
  state.pausedMove = null;
  return startPointMove(ctx, target, paused.mode);
}
