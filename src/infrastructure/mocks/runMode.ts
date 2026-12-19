import type { Movement } from '@/domain/movement';
import type { MoveMode, PathView } from '@/domain/path';
import type { MockResponse } from './idempotency';
import { accept, confirm, reject, type Ctx, type WorldState } from './worldState';

/*
 * Mock stand-in for the server's run/stamina rules (server PR #109/#110, hypothesis numbers):
 * running is 1.5x as fast, drains stamina per game second and falls back to walking at zero;
 * resting on foot or standing still refills it slowly. The real numbers are the server's.
 */
export const RUN_SPEEDUP = 1.5;
const DRAIN_PER_SECOND = 0.04;
const REGEN_PER_SECOND = 0.01;

/** Where the move stood at game second `t`: share of the path done (`p`). Speed is constant after it. */
export interface MoveAnchor {
  t: number;
  p: number;
}

const speedOf = (m: Movement, mode: MoveMode): number =>
  ((mode === 'run' ? RUN_SPEEDUP : 1) * 1) / Math.max(1, m.path.total_seconds);

/** Share of the path done at `t` (clamped), following the anchor and the current mode. */
export function progressAt(state: WorldState, m: Movement, t: number): number {
  const a = state.moveAnchor;
  if (!a) return 0;
  const p =
    t >= a.t
      ? a.p + (t - a.t) * speedOf(m, m.mode ?? 'walk')
      : (a.p * (t - m.started_at_seconds)) / Math.max(1, a.t - m.started_at_seconds);
  return Math.min(1, Math.max(0, p));
}

/** Refill/drain the stamina up to game second `to` with whatever mode held since the last update. */
function advanceStamina(state: WorldState, to: number): void {
  const s = state.character.stamina;
  const dt = Math.max(0, to - state.staminaAt);
  state.staminaAt = Math.max(state.staminaAt, to);
  if (!s) return;
  const delta = state.movement?.mode === 'run' ? -DRAIN_PER_SECOND * dt : REGEN_PER_SECOND * dt;
  s.current = Math.min(s.max, Math.max(0, s.current + delta));
}

/** `arrives_at_seconds` and the planned stamina switch from the anchor at `t`. */
function reschedule(state: WorldState, m: Movement, t: number): void {
  const p = progressAt(state, m, t);
  m.arrives_at_seconds = t + Math.ceil((1 - p) / speedOf(m, m.mode ?? 'walk'));
  delete m.mode_switch;
  const stamina = state.character.stamina;
  if (m.mode === 'run' && stamina) {
    const at = t + Math.floor(stamina.current / DRAIN_PER_SECOND);
    if (at < m.arrives_at_seconds) m.mode_switch = { at_seconds: at, mode: 'walk' };
  }
}

const rounded = (state: WorldState) => {
  const s = state.character.stamina;
  return s && { current: Math.round(s.current), max: s.max };
};

/** A new move at `start`: anchors the progress and, for a run, plans the stamina switch. */
export function beginMove(
  state: WorldState,
  path: PathView,
  start: number,
  mode: MoveMode,
  route?: Pick<Movement, 'route' | 'from' | 'to'>,
): Movement {
  advanceStamina(state, start);
  const m: Movement = {
    ...route,
    path,
    started_at_seconds: start,
    arrives_at_seconds: start,
    progress: 0,
    point: path.points[0],
    mode,
  };
  state.moveAnchor = { t: start, p: 0 };
  reschedule(state, m, start);
  return m;
}

function switchTo(state: WorldState, m: Movement, mode: MoveMode, t: number, reason: string) {
  state.moveAnchor = { t, p: progressAt(state, m, t) };
  m.mode = mode;
  reschedule(state, m, t);
  const text =
    reason === 'stamina_depleted'
      ? '숨이 차서 걷기로 돌아왔다.'
      : mode === 'run'
        ? '달리기 시작.'
        : '걷기로 전환.';
  confirm(
    state,
    {
      kind: 'move_mode_changed',
      payload: {
        mode,
        reason,
        arrives_at_seconds: m.arrives_at_seconds,
        stamina: rounded(state),
        ...(m.mode_switch ? { mode_switch: m.mode_switch } : {}),
      },
    },
    text,
  );
}

/** Lazy tick: the planned stamina switch happens at its second, then stamina is brought to now. */
export function tickRun({ state, gameSeconds }: Ctx): void {
  const m = state.movement;
  const now = gameSeconds();
  if (m?.mode === 'run' && m.mode_switch && now >= m.mode_switch.at_seconds) {
    const at = m.mode_switch.at_seconds;
    advanceStamina(state, at);
    if (state.character.stamina) state.character.stamina.current = 0;
    switchTo(state, m, 'walk', at, 'stamina_depleted');
  }
  advanceStamina(state, now);
}

/** `set_move_mode`: only while moving; the server re-plans arrival, the path stays. */
export function setMoveMode(ctx: Ctx, mode: unknown): MockResponse {
  const { state, gameSeconds } = ctx;
  const m = state.movement;
  if (mode !== 'walk' && mode !== 'run') {
    return reject(state, 'INVALID_ACTION', '알 수 없는 이동 수단입니다.');
  }
  if (!m) return reject(state, 'INVALID_ACTION', '이동 중이 아닙니다.');
  if ((m.mode ?? 'walk') === mode) return reject(state, 'INVALID_ACTION', '이미 그 수단입니다.');
  const now = gameSeconds();
  advanceStamina(state, now);
  if (mode === 'run' && (state.character.stamina?.current ?? 1) < 1) {
    return reject(state, 'INVALID_ACTION', '스태미나가 없어 달릴 수 없습니다.');
  }
  switchTo(state, m, mode, now, 'player');
  // A different timetable: this character leaves the joint move and rolls on their own.
  if (state.party.move?.state === 'departed') state.party.move = null;
  return accept(state, { start: now, end: m.arrives_at_seconds }, 0);
}

/** Arrival or cancel: stamina is settled up to now with the mode that held, then the move is over. */
export function endMove(state: WorldState): void {
  state.moveAnchor = null;
}
