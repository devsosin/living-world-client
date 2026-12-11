import type { ActionAccepted, ActionId, ActionRejected, ActionRequest } from '@/domain/actions';
import type { Character, Position } from '@/domain/character';
import type { WorldEvent } from '@/domain/events';
import type { Encounter, Movement } from '@/domain/movement';
import type { WorldSnapshot } from '@/domain/snapshot';
import type { SquadUnit } from '@/domain/squad';
import { Idempotency, type MockResponse } from './idempotency';
import {
  BASE_GAME_S,
  ENCOUNTER_AT,
  MOCK_MAP,
  SLOT_CAPACITY,
  START_LOCATION_ID,
  TIME_SCALE,
} from './seed';

export interface MockWorldOptions {
  /** Wall-clock source in ms; tests control it with fake timers. */
  now?: () => number;
  slotCapacity?: number;
}

type Outcome = Pick<MockResponse, 'status'> & { body: ActionAccepted | ActionRejected };

/**
 * In-memory stand-in for the server's world (move, encounter, join flow). The client never
 * runs this in production; it exists so screens and tests work without a server.
 */
export class MockWorld {
  private readonly now: () => number;
  private readonly slotCapacity: number;
  private startedAtMs = 0;
  private version = 1;
  private seq = 0;
  private jobs = 0;
  private units: SquadUnit[] = [];
  private position: Position = { kind: 'node', location_id: START_LOCATION_ID };
  private movement: Movement | null = null;
  /** Route progress at the start and end of the current move (0..1 along the route). */
  private leg: { from: number; to: number } | null = null;
  private encounter: Encounter | null = null;
  private idempotency = new Idempotency();
  /** Confirmed events, kept for the WebSocket mock (client#2). */
  readonly events: WorldEvent[] = [];

  constructor(options: MockWorldOptions = {}) {
    this.now = options.now ?? Date.now;
    this.slotCapacity = options.slotCapacity ?? SLOT_CAPACITY;
    this.startedAtMs = this.now();
  }

  reset(): void {
    this.startedAtMs = this.now();
    this.version = 1;
    this.seq = 0;
    this.jobs = 0;
    this.units = [];
    this.position = { kind: 'node', location_id: START_LOCATION_ID };
    this.movement = null;
    this.leg = null;
    this.encounter = null;
    this.idempotency = new Idempotency();
    this.events.length = 0;
  }

  snapshot(): WorldSnapshot {
    this.settle();
    const gameNow = this.gameSeconds();
    const character: Character = {
      id: 'player_1',
      name: '모험가',
      level: 1,
      hp: 100,
      max_hp: 100,
      mp: 30,
      max_mp: 30,
      position: this.currentPosition(gameNow),
    };
    return {
      seq: this.seq,
      state_version: this.version,
      clock: { game_time_s: gameNow, time_scale: TIME_SCALE, server_time_ms: this.now() },
      map: MOCK_MAP,
      character,
      squad: { slot_capacity: this.slotCapacity, units: [...this.units] },
      movement: this.movement,
      encounter: this.encounter,
      available_actions: this.availableActions(),
    };
  }

  submit(req: ActionRequest): Outcome {
    const fingerprint = JSON.stringify([
      req.action_id,
      req.target_id ?? null,
      req.expected_state_version,
    ]);
    const replay = this.idempotency.check(req.idempotency_key, fingerprint);
    if (replay)
      return (
        replay.response ??
        this.reject(422, 'IDEMPOTENCY_KEY_CONFLICT', '같은 멱등 키로 다른 요청을 보냈습니다.')
      );

    this.settle();
    const outcome = this.execute(req);
    if (outcome.status !== 409)
      this.idempotency.remember(req.idempotency_key, fingerprint, outcome);
    return outcome;
  }

  private execute(req: ActionRequest): Outcome {
    if (req.expected_state_version !== this.version) {
      return this.reject(
        409,
        'STALE_STATE_VERSION',
        '상태 버전이 달라졌습니다. 최신 상태를 다시 받으세요.',
      );
    }
    switch (req.action_id) {
      case 'inspect_map':
        return this.accept(null, 0);
      case 'move_to_location':
        return this.startMove(req.target_id);
      case 'cancel_move':
        return this.cancelMove();
      case 'join_squad':
        return this.joinSquad(req.target_id);
      default:
        return this.reject(422, 'INVALID_ACTION', `알 수 없는 행동: ${String(req.action_id)}`);
    }
  }

  private startMove(targetId: string | undefined): Outcome {
    if (!MOCK_MAP.locations.some((l) => l.id === targetId)) {
      return this.reject(404, 'TARGET_NOT_FOUND', '목적지를 찾을 수 없습니다.');
    }
    if (this.movement) return this.reject(422, 'ALREADY_MOVING', '이미 이동 중입니다.');
    const leg = this.planLeg(targetId as string);
    if (!leg) return this.reject(422, 'NOT_ADJACENT', '바로 이동할 수 없는 곳입니다.');

    const start = this.gameSeconds();
    const end = start + leg.cost_game_s;
    this.leg = { from: leg.from, to: leg.to };
    this.movement = {
      route_id: leg.route.id,
      from_id: leg.from_id,
      to_id: targetId as string,
      started_at_game_s: start,
      arrives_at_game_s: end,
    };
    this.encounter = null;
    this.confirm({
      kind: 'move_started',
      payload: { route_id: leg.route.id, arrives_at_game_s: end },
    });
    return this.accept({ start, end }, leg.cost_game_s / TIME_SCALE);
  }

  /** Route progress to travel (0 = route.from_id, 1 = route.to_id) from where the character is. */
  private planLeg(targetId: string) {
    const here = this.position;
    if (here.kind === 'node') {
      const route = MOCK_MAP.routes.find(
        (r) =>
          (r.from_id === here.location_id && r.to_id === targetId) ||
          (r.to_id === here.location_id && r.from_id === targetId),
      );
      if (!route) return null;
      const from = route.from_id === here.location_id ? 0 : 1;
      return {
        route,
        from,
        to: 1 - from,
        from_id: here.location_id,
        cost_game_s: route.cost_game_s,
      };
    }
    // Stopped part-way along a route: may continue to either end.
    const route = MOCK_MAP.routes.find((r) => r.id === here.route_id);
    if (!route || (targetId !== route.from_id && targetId !== route.to_id)) return null;
    const to = targetId === route.to_id ? 1 : 0;
    return {
      route,
      from: here.progress,
      to,
      from_id: to === 1 ? route.from_id : route.to_id,
      cost_game_s: route.cost_game_s * Math.abs(to - here.progress),
    };
  }

  private cancelMove(): Outcome {
    if (!this.movement) return this.reject(422, 'NOT_MOVING', '이동 중이 아닙니다.');
    // PHASE 0 default (open question 54): stop where the character is on the route.
    const stopped = this.currentPosition(this.gameSeconds());
    this.position = stopped;
    this.movement = null;
    this.leg = null;
    this.confirm({ kind: 'move_cancelled', payload: { position: stopped } });
    return this.accept(null, 0);
  }

  private joinSquad(targetId: string | undefined): Outcome {
    const enc = this.encounter;
    if (!enc || enc.id !== targetId)
      return this.reject(404, 'TARGET_NOT_FOUND', '대상 조우가 없습니다.');
    if (!enc.tameable) return this.reject(422, 'INVALID_ACTION', '편입할 수 없는 대상입니다.');
    if (this.units.length >= this.slotCapacity) {
      return this.reject(422, 'SQUAD_FULL', '지휘 슬롯이 가득 찼습니다. 방생하거나 교체하세요.');
    }
    const unit: SquadUnit = {
      id: `unit_${this.units.length + 1}`,
      kind: 'captured_monster',
      species_id: enc.species_id,
      name: enc.name,
    };
    this.units.push(unit);
    this.encounter = null;
    this.confirm({ kind: 'squad_joined', payload: unit });
    return this.accept(null, 0);
  }

  /** Lazy world tick: resolve an arrival whose time has passed. */
  private settle(): void {
    const m = this.movement;
    if (!m || this.gameSeconds() < m.arrives_at_game_s) return;
    this.position = { kind: 'node', location_id: m.to_id };
    this.movement = null;
    this.leg = null;
    this.confirm({ kind: 'move_arrived', payload: { location_id: m.to_id } });
    const spawn = ENCOUNTER_AT[m.to_id];
    if (spawn) {
      this.encounter = { id: `enc_${this.seq + 1}`, ...spawn };
      this.confirm({ kind: 'encounter_started', payload: this.encounter });
    }
  }

  private currentPosition(gameNow: number): Position {
    const m = this.movement;
    if (!m) return this.position;
    const leg = this.leg;
    if (!leg) return this.position;
    const span = m.arrives_at_game_s - m.started_at_game_s;
    const t = Math.min(1, Math.max(0, (gameNow - m.started_at_game_s) / span));
    return { kind: 'edge', route_id: m.route_id, progress: leg.from + (leg.to - leg.from) * t };
  }

  private availableActions(): ActionId[] {
    if (this.movement) return ['inspect_map', 'cancel_move'];
    const actions: ActionId[] = ['inspect_map', 'move_to_location'];
    if (this.encounter?.tameable) actions.push('join_squad');
    return actions;
  }

  private gameSeconds(): number {
    return BASE_GAME_S + ((this.now() - this.startedAtMs) / 1000) * TIME_SCALE;
  }

  private confirm(event: Omit<WorldEvent, 'seq' | 'state_version'>): void {
    this.seq += 1;
    this.version += 1;
    this.events.push({ ...event, seq: this.seq, state_version: this.version } as WorldEvent);
  }

  private accept(game: { start: number; end: number } | null, realSeconds: number): Outcome {
    this.jobs += 1;
    const body: ActionAccepted = {
      status: 'accepted',
      action_job_id: `job_${this.jobs}`,
      game_start_s: game?.start ?? null,
      game_end_s: game?.end ?? null,
      real_duration_seconds: realSeconds,
      state_version: this.version,
      available_actions: this.availableActions(),
    };
    return { status: 200, body };
  }

  private reject(status: number, code: string, message: string): Outcome {
    return { status, body: { status: 'rejected', code, message, state_version: this.version } };
  }
}
