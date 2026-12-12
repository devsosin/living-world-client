import { ERROR_STATUS, type ActionId, type ErrorCode } from '@/domain/actions';
import type { Tactic, Unit } from '@/domain/army';
import type { Character } from '@/domain/character';
import type { EventBody, WorldEvent } from '@/domain/events';
import type { Encounter, Movement } from '@/domain/movement';
import { Idempotency, type MockResponse } from './idempotency';
import { INITIAL_CHARACTER, START_GAME_SECONDS, START_LOCATION, TIME_SCALE } from './seed';

/** Mutable state of the mock world; the action modules change it, `MockWorld` serves it. */
export interface WorldState {
  startedAtMs: number;
  /** Command slots; the army is full at this many units. */
  slotLimit: number;
  version: number;
  seq: number;
  jobs: number;
  nextEntityId: number;
  character: Character;
  units: Unit[];
  /** Waiting captures, oldest first. */
  pending: Unit[];
  tactic: Tactic;
  movement: Movement | null;
  encounter: Encounter | null;
  idempotency: Idempotency;
  /** Confirmed events, kept for the WebSocket mock (client#2). */
  events: WorldEvent[];
}

/** What the action modules need: the state and the clock. */
export interface Ctx {
  state: WorldState;
  /** Current game time in whole seconds. */
  gameSeconds(): number;
}

export function createState(now: number, slotLimit: number): WorldState {
  return {
    startedAtMs: now,
    slotLimit,
    version: 1,
    seq: 0,
    jobs: 0,
    nextEntityId: 100,
    character: structuredClone({
      ...INITIAL_CHARACTER,
      position: { type: 'at_node', location: START_LOCATION },
    } as Character),
    units: [],
    pending: [],
    tactic: 'balanced',
    movement: null,
    encounter: null,
    idempotency: new Idempotency(),
    events: [],
  };
}

export function gameSecondsAt(state: WorldState, nowMs: number): number {
  return START_GAME_SECONDS + Math.floor(((nowMs - state.startedAtMs) / 1000) * TIME_SCALE);
}

/** Bumps `state_version` and records the confirmed event with its server-template text. */
export function confirm(state: WorldState, body: EventBody, text: string): void {
  state.seq += 1;
  state.version += 1;
  state.events.push({ seq: state.seq, state_version: state.version, text, ...body });
}

export function availableActions(state: WorldState): ActionId[] {
  if (state.movement) return ['cancel_move', 'set_tactic'];
  const actions: ActionId[] = ['move_to_location', 'move_to_point', 'set_tactic', 'rest'];
  if (state.pending.length > 0) {
    actions.push(state.units.length < state.slotLimit ? 'enlist_unit' : 'replace_unit');
  }
  if (state.units.length > 0 || state.pending.length > 0) actions.push('release_unit');
  return actions;
}

/** Accepted response; `game` is null for instant actions. */
export function accept(
  state: WorldState,
  game: { start: number; end: number } | null,
  realSeconds: number,
): MockResponse {
  state.jobs += 1;
  return {
    status: 200,
    body: {
      status: 'accepted',
      action_job_id: `job_${state.jobs}`,
      game_start_seconds: game?.start ?? null,
      game_end_seconds: game?.end ?? null,
      real_duration_seconds: realSeconds,
      state_version: state.version,
      available_actions: availableActions(state),
    },
  };
}

export function reject(state: WorldState, code: ErrorCode, message: string): MockResponse {
  return {
    status: ERROR_STATUS[code],
    body: { status: 'rejected', code, message, state_version: state.version },
  };
}
