import { ERROR_STATUS, type ActionId, type ErrorCode } from '@/domain/actions';
import type { Tactic, Unit } from '@/domain/army';
import type { FormationPlacement } from '@/domain/formation';
import type { Character } from '@/domain/character';
import type { EventBody, Narration, WorldEvent } from '@/domain/events';
import type { WorldView } from '@/domain/world';
import type { Encounter, Movement } from '@/domain/movement';
import type { SpecialAction } from '@/domain/specialActions';
import type { PausedMove, Rest } from '@/domain/rest';
import { canApproach } from './nearbyWorld';
import type { MockCrowd } from './nearbyWorld';
import { newDiscovery, specialActionIds, type DiscoveryState } from './discovery';
import { phase2Actions } from './phase2/available';
import { createP2, withPhase2, type P2State, type Scenario } from './phase2/state';
import { promoteActions } from './unitJobs';
import { unitStatActions } from './unitStats';
import { canTrainDummy, withStatSystem } from './statActions';
import { createParty, partyActions, type MockParty } from './partyActions';
import { Idempotency, type MockResponse } from './idempotency';
import {
  INITIAL_CHARACTER,
  MOCK_WORLD,
  START_GAME_SECONDS,
  START_LOCATION,
  TIME_SCALE,
} from './seed';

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
  /** Gold and food the daily settlement draws on (the mock keeps them apart from the bag). */
  supplies: { gold: number; food: number };
  units: Unit[];
  /** 통솔 tier 0..4; absent = the server does not send it yet (server #443). */
  leadershipTier?: number;
  /** Waiting captures, oldest first. */
  pending: Unit[];
  tactic: Tactic;
  /** Saved formation placements (design/28); empty = automatic. */
  formation: FormationPlacement[];
  movement: Movement | null;
  /** Share of the move done at a game second; the constant-speed base of the progress (`runMode`). */
  moveAnchor: { t: number; p: number } | null;
  /** Game second the stamina was last brought up to date. */
  staminaAt: number;
  encounter: Encounter | null;
  /** Resting since a game second (server `rest`), with the HP/MP it started from. */
  rest: Rest | null;
  restFrom: { hp: number; mp: number } | null;
  /** Move stopped after a battle, waiting for `resume_move` (server `paused_move`). */
  pausedMove: PausedMove | null;
  /** `continue_after_battle` of the current move (server default: true). */
  continueAfterBattle: boolean;
  idempotency: Idempotency;
  /** Current game seconds; set by `MockWorld` so state-only helpers (available actions) can ask. */
  clock: () => number;
  /** Narration kinds already said during the current move. */
  narrated: Set<string>;
  /** Game second of the last check that was narrated (the tick is lazy and re-walks the path). */
  narratedUntil: number;
  /** Factions, territories and events (PHASE 1). */
  world: WorldView;
  /** Mock war scenario step: 0 not started, 1 ongoing, 2 ended. */
  warPhase: number;
  /** Confirmed events, kept for the WebSocket mock (client#2). */
  events: WorldEvent[];
  /** Special actions the server marked (design/29). */
  specials: SpecialAction[];
  /** Automatic discovery progress (hint, revealed trace, clues). */
  discovery: DiscoveryState;
  /** PHASE 2: bag loot, discovered skills, dungeon run (the rest is in `character`). */
  p2: P2State;
  /** PHASE 4 party: this character's party, sent and received invites. */
  party: MockParty;
  /** Dev shortcuts (`window.__mock.world`): roamers another player's fight holds, and non-party players standing around. */
  crowd: MockCrowd;
}

/** What the action modules need: the state and the clock. */
export interface Ctx {
  state: WorldState;
  /** Current game time in whole seconds. */
  gameSeconds(): number;
}

export function createState(
  now: number,
  slotLimit: number,
  scenario: Scenario = 'default',
): WorldState {
  return {
    startedAtMs: now,
    slotLimit,
    version: 1,
    seq: 0,
    jobs: 0,
    nextEntityId: 100,
    character: structuredClone(
      withStatSystem(
        withPhase2(
          {
            ...INITIAL_CHARACTER,
            position: { type: 'at_node', location: START_LOCATION },
          } as Character,
          scenario,
        ),
        // One point per level gained so far (level 4 → 3), none spent.
        INITIAL_CHARACTER.level - 1,
      ),
    ),
    supplies: { gold: 30, food: 6 },
    units: [],
    pending: [],
    tactic: 'balanced',
    formation: [],
    movement: null,
    moveAnchor: null,
    staminaAt: START_GAME_SECONDS,
    encounter: null,
    rest: null,
    restFrom: null,
    pausedMove: null,
    continueAfterBattle: true,
    idempotency: new Idempotency(),
    clock: () => START_GAME_SECONDS,
    narrated: new Set(),
    narratedUntil: 0,
    world: structuredClone(MOCK_WORLD),
    warPhase: 0,
    events: [],
    specials: [],
    discovery: newDiscovery(),
    p2: createP2(scenario),
    party: createParty(),
    crowd: { engaged: [], strangers: [] },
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

/**
 * Confirmed narration: takes a `seq` but does not bump `state_version` (it changes no state).
 */
export function narrate(state: WorldState, payload: Narration): void {
  state.seq += 1;
  state.events.push({
    seq: state.seq,
    state_version: state.version,
    text: payload.text,
    kind: 'narration',
    payload,
  });
}

export function availableActions(state: WorldState): ActionId[] {
  const base = [...baseActions(state), ...phase2Actions(state), ...partyActions(state)];
  // A special action's `action_id` is always offered too (design/29 3.1).
  return [...base, ...specialActionIds(state).filter((id) => !base.includes(id))];
}

function baseActions(state: WorldState): ActionId[] {
  if (state.p2.dungeon) return ['leave_dungeon'];
  const allocate: ActionId[] =
    (state.character.unspent_points ?? 0) > 0 && !state.encounter ? ['allocate_stat'] : [];
  const battle = state.encounter ? [] : (['set_formation'] as const);
  allocate.push(...unitStatActions(state), ...promoteActions(state));
  if (state.character.auto_training) allocate.push('stop_training');
  else if (canTrainDummy(state)) allocate.push('start_training', 'train_dummy');
  // Like the server: a move in progress lists `cancel_move`, not the move actions it also accepts.
  if (state.movement) return ['cancel_move', 'set_move_mode', 'set_tactic', ...battle, ...allocate];
  const actions: ActionId[] = [
    'move_to_location',
    'move_to_point',
    'set_tactic',
    ...battle,
    ...allocate,
  ];
  const { hp, mp, stats } = state.character;
  if (!state.rest && !state.encounter && (hp < stats.max_hp || mp < stats.max_mp)) {
    actions.push('rest');
  }
  if (state.pausedMove) actions.push('resume_move');
  if (state.pending.length > 0) {
    actions.push(state.units.length < state.slotLimit ? 'enlist_unit' : 'replace_unit');
  }
  if (state.units.length > 0 || state.pending.length > 0) actions.push('release_unit');
  if (state.units.some((u) => u.kind.type === 'captured_monster')) actions.push('feed_unit');
  if (state.world.events.some((e) => e.state === 'active')) actions.push('contribute_event');
  if (canApproach({ state, gameSeconds: state.clock })) actions.push('approach_nearby');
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

/** Training-ground markers (`special_actions[].kind = "training"`): only where `train_dummy` applies; no `train_dummy` while auto training runs. */
export function trainingSpecials(state: WorldState): SpecialAction[] {
  const mark = (action_id: ActionId, label: string): SpecialAction => ({
    id: `sa_${action_id}_`,
    kind: 'training',
    label,
    action_id,
  });
  if (state.character.auto_training) return [mark('stop_training', '수련 멈춤')];
  if (!canTrainDummy(state)) return [];
  return [mark('train_dummy', '허수아비 공격'), mark('start_training', '자동 수련')];
}
