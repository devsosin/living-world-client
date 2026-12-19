import type {
  BattleActionCandidate,
  BattleEnd,
  BattleFrame,
  BattleInputDraft,
  BattleStartInfo,
  FrameEvent,
  FrameUnit,
  TamedInfo,
  Vec2,
} from '@/domain/battle';
import { accepted, isValidInput, rejected, type BattleInputResult } from './battleInput';
import {
  ATTACK_DAMAGE,
  createRng,
  dist,
  FIREBALL,
  FLEE_MARGIN,
  GUARD,
  HIT_CHANCE,
  MAP,
  MAX_TICKS,
  MELEE_RANGE,
  MOVE_PER_TICK,
  round2,
  stepToward,
  TAME_COOLDOWN_TICKS,
  TAME_HP_RATIO,
  TAME_RANGE,
  TICK_MS,
} from './battleRules';

const PLAYER = 1;
const WOLF = 2;

/** How the player looks in a mock battle (dev preview of job bodies and weapon overlays). */
export interface MockLook {
  job: string;
  weapon_type?: string;
}

export const mockStartInfo = (battleId: number, look?: MockLook): BattleStartInfo => ({
  battle_id: battleId,
  map: { ...MAP },
  tick_ms: TICK_MS,
  max_ticks: MAX_TICKS,
  units: [
    {
      id: PLAYER,
      side: 'allied',
      is_player: true,
      max_hp: 60,
      max_mp: 20,
      ...(look && { appearance: look }),
      ...(look?.weapon_type === 'bow' && { attack_range: 5 }),
    },
    {
      id: WOLF,
      side: 'hostile',
      is_player: false,
      max_hp: 40,
      max_mp: 0,
      ...(look && { appearance: { species: 'wolf' } }),
    },
  ],
});

interface Unit extends FrameUnit {
  maxHp: number;
}

/** What the mock stream and registry need from a simulated battle (one player, or a joint one). */
export interface BattleSim {
  readonly battleId: number;
  readonly start: BattleStartInfo;
  readonly ended: boolean;
  frame(): BattleFrame;
  step(): Step;
  submit(input: BattleInputDraft): BattleInputResult;
}

export interface Step {
  frame: BattleFrame;
  /** Set on the tick the battle ends. */
  end: BattleEnd | null;
}

/**
 * Deterministic one-player-vs-one-wolf battle: same seed and same inputs give the same frames.
 * Inputs are applied at the start of the next tick (`applied_tick`), like the server. Frame
 * data is only what the server contract carries; nothing here is imported by production code.
 */
export class MockBattle {
  readonly start: BattleStartInfo;
  private readonly rng: () => number;
  private tick = 0;
  private finished = false;
  private moveTarget: Vec2 | null = null;
  private guardTicks = 0;
  private wolfFled = false;
  private queue: BattleInputDraft[] = [];
  private units: Unit[] = [
    { id: PLAYER, pos: [4, 8], hp: 60, maxHp: 60, mp: 20, cd: [], state: 'idle' },
    { id: WOLF, pos: [18, 8], hp: 40, maxHp: 40, mp: 0, cd: [], state: 'idle' },
  ];

  constructor(
    readonly battleId = 7,
    seed = 1,
    /** HP ratio at or below which the wolf flees (0 = never, the default). */
    private readonly fleeBelow = 0,
    look?: MockLook,
  ) {
    this.start = mockStartInfo(battleId, look);
    this.rng = createRng(seed);
  }

  get ended(): boolean {
    return this.finished;
  }

  get currentTick(): number {
    return this.tick;
  }

  private get player(): Unit {
    return this.units[0]!;
  }
  private get wolf(): Unit {
    return this.units[1]!;
  }

  /** The frame as of now (what a reconnecting client gets in `battle_snapshot`). */
  frame(events: FrameEvent[] = []): BattleFrame {
    return {
      battle_id: this.battleId,
      tick: this.tick,
      units: this.units.map((u) => ({
        id: u.id,
        hp: u.hp,
        mp: u.mp,
        state: u.state,
        pos: [round2(u.pos[0]), round2(u.pos[1])],
        cd: u.cd.map((c) => ({ ...c })),
      })),
      events,
      available_actions: this.candidates(),
    };
  }

  /** The server's own rule check for a skill/tame input; null means it would be accepted. */
  private check(input: BattleInputDraft): ReturnType<typeof rejected> | null {
    const err = (code: Parameters<typeof rejected>[0], msg: string) => rejected(code, msg, 0);
    if (this.finished) return err('BATTLE_ENDED', '전투가 이미 끝났다.');
    if (!isValidInput(input)) return err('INVALID_ACTION', '잘못된 전투 입력');
    const { player, wolf } = this;
    if (input.action_id === 'use_skill') {
      if (input.skill_id !== 'fireball' && input.skill_id !== 'guard')
        return err('INVALID_ACTION', '알 수 없는 스킬');
      if (player.cd.some((c) => c.skill === input.skill_id))
        return err('ON_COOLDOWN', '재사용 대기 중');
      if (input.skill_id === 'fireball') {
        if (input.target_id !== WOLF) return err('TARGET_NOT_FOUND', '대상이 없다.');
        if (player.mp < FIREBALL.mp) return err('NOT_ENOUGH_MP', 'MP 가 부족하다.');
        if (dist(player.pos, wolf.pos) > FIREBALL.range) return err('OUT_OF_RANGE', '사거리 밖');
      }
    }
    if (input.action_id === 'tame') {
      if (input.target_id !== WOLF || !this.units.includes(wolf))
        return err('TARGET_NOT_FOUND', '대상이 없다.');
      if (player.cd.some((c) => c.skill === 'tame')) return err('ON_COOLDOWN', '재사용 대기 중');
      if (dist(player.pos, wolf.pos) > TAME_RANGE) return err('OUT_OF_RANGE', '너무 멀다.');
    }
    return null;
  }

  /** Candidates with the same checks as `submit`, so a button is enabled exactly when it would pass. */
  private candidates(): BattleActionCandidate[] {
    if (this.finished || this.units.length < 2) return [];
    const options: BattleActionCandidate[] = [
      { action_id: 'use_skill', skill_id: 'fireball', targets: [WOLF], enabled: true },
      { action_id: 'use_skill', skill_id: 'guard', enabled: true },
      { action_id: 'tame', targets: [WOLF], enabled: true },
    ];
    return options.map(({ targets, ...c }) => {
      const failure = this.check(
        c.action_id === 'tame'
          ? { action_id: 'tame', target_id: WOLF }
          : { action_id: 'use_skill', skill_id: c.skill_id!, target_id: targets?.[0] },
      );
      const reason = failure?.body.code as BattleActionCandidate['reason'];
      // One entry per skill: the foe is listed only while this skill can be used on it.
      return failure ? { ...c, enabled: false, reason } : { ...c, ...(targets && { targets }) };
    });
  }

  /** Validates in the server's order; accepted inputs are queued for the next tick. */
  submit(input: BattleInputDraft): BattleInputResult {
    const failure = this.check(input);
    if (failure) return failure;
    this.queue.push(input);
    return accepted(this.battleId, this.tick + 1);
  }

  /** Advances one tick and returns the frame (plus the result on the last tick). */
  step(): Step {
    this.tick += 1;
    const events: FrameEvent[] = [];
    const p = this.player;
    const w = this.wolf;
    for (const u of this.units) {
      u.cd = u.cd.map((c) => ({ ...c, ticks: c.ticks - 1 })).filter((c) => c.ticks > 0);
      u.state = u.hp === 0 ? 'defeated' : 'idle';
    }
    let acted = false;
    let tamed = false;
    for (const input of this.queue.splice(0)) {
      if (input.action_id === 'move_unit') {
        this.moveTarget = [Math.min(MAP.width, input.to.x), Math.min(MAP.height, input.to.y)];
      } else if (input.action_id === 'set_auto') {
        this.moveTarget = null;
      } else if (input.action_id === 'use_skill' && !acted) {
        acted = true;
        if (input.skill_id === 'guard') {
          p.cd.push({ skill: 'guard', ticks: GUARD.cooldownTicks });
          this.guardTicks = GUARD.durationTicks;
          events.push({ type: 'skill_used', unit: PLAYER, skill: 'guard' });
        } else {
          p.mp -= FIREBALL.mp;
          p.cd.push({ skill: 'fireball', ticks: FIREBALL.cooldownTicks });
          w.hp = Math.max(0, w.hp - FIREBALL.damage);
          p.state = 'casting';
          events.push({
            type: 'skill_used',
            unit: PLAYER,
            skill: 'fireball',
            target: WOLF,
            damage: FIREBALL.damage,
          });
        }
      } else if (input.action_id === 'tame' && !acted) {
        acted = true;
        p.cd.push({ skill: 'tame', ticks: TAME_COOLDOWN_TICKS });
        tamed = w.hp <= w.maxHp * TAME_HP_RATIO;
        events.push({ type: 'tame_attempted', unit: PLAYER, target: WOLF, success: tamed });
      }
    }
    if (!tamed) {
      this.move(p, this.moveTarget ?? w.pos, this.moveTarget ? 0 : MELEE_RANGE);
      if (this.moveTarget && dist(p.pos, this.moveTarget) < 1e-9) this.moveTarget = null;
      const fleeing = w.hp > 0 && w.hp <= w.maxHp * this.fleeBelow;
      if (fleeing) {
        // Runs away from the player at 0.7x speed and no longer bites.
        const away: Vec2 = [w.pos[0] * 2 - p.pos[0], w.pos[1] * 2 - p.pos[1]];
        w.pos = stepToward(w.pos, away, MOVE_PER_TICK * 0.7);
        w.pos = [
          Math.min(MAP.width, Math.max(0, w.pos[0])),
          Math.min(MAP.height, Math.max(0, w.pos[1])),
        ];
        this.wolfFled =
          Math.min(w.pos[0], w.pos[1], MAP.width - w.pos[0], MAP.height - w.pos[1]) <= 0;
      } else this.move(w, p.pos, MELEE_RANGE);
      if (!acted) this.attack(p, w, ATTACK_DAMAGE.player, events);
      if (fleeing) w.state = 'fleeing';
      const bite =
        this.guardTicks > 0
          ? Math.ceil(ATTACK_DAMAGE.wolf * GUARD.damageRatio)
          : ATTACK_DAMAGE.wolf;
      if (!fleeing) this.attack(w, p, bite, events);
      this.guardTicks = Math.max(0, this.guardTicks - 1);
    }
    for (const u of this.units) {
      if (u.hp === 0 && u.state !== 'defeated') {
        u.state = 'defeated';
        events.push({ type: 'defeated', unit: u.id });
      }
    }
    // A tamed monster leaves the battle: it is gone from this tick's frame, like on the server.
    const taken: TamedInfo[] = tamed
      ? [{ id: WOLF, species: 'wolf', hp: w.hp, max_hp: w.maxHp }]
      : [];
    if (tamed || this.wolfFled) this.units = this.units.filter((u) => u.id !== WOLF);
    const end = this.resolve(tamed, taken);
    return { frame: this.frame(events), end };
  }

  private move(u: Unit, goal: Vec2, stopAt: number): void {
    if (u.hp === 0 || u.state === 'casting' || dist(u.pos, goal) <= stopAt) return;
    u.pos = stepToward(u.pos, goal, MOVE_PER_TICK);
    u.state = 'moving';
  }

  private attack(from: Unit, to: Unit, damage: number, events: FrameEvent[]): void {
    if (from.hp === 0 || to.hp === 0 || from.state === 'casting') return;
    if (dist(from.pos, to.pos) > MELEE_RANGE) return;
    const hit = this.rng() < HIT_CHANCE;
    if (hit) to.hp = Math.max(0, to.hp - damage);
    from.state = 'attacking';
    events.push({
      type: 'attacked',
      attacker: from.id,
      target: to.id,
      hit,
      damage: hit ? damage : 0,
      target_hp: to.hp,
    });
  }

  private resolve(tamed: boolean, taken: TamedInfo[]): BattleEnd | null {
    const end = (result: BattleEnd['result']): BattleEnd => {
      this.finished = true;
      return { battle_id: this.battleId, tick: this.tick, result, tamed: taken };
    };
    const p = this.player;
    const w = this.wolf;
    if (tamed || w.hp === 0) {
      // Taming the last hostile is a victory without that monster's bounty.
      return end(
        tamed
          ? { type: 'victory', experience: 0, gold: 0, drops: [] }
          : { type: 'victory', experience: 30, gold: 12, drops: ['wolf_pelt'] },
      );
    }
    if (this.wolfFled) {
      // A fled enemy pays by the damage it took; no drops, no taming.
      const dealt = (w.maxHp - w.hp) / w.maxHp;
      return end({
        type: 'victory',
        experience: Math.round(30 * dealt),
        gold: Math.round(12 * dealt),
        drops: [],
      });
    }
    if (p.hp === 0) {
      return end({
        type: 'defeat',
        hp_recovery_ratio: 0.5,
        experience_loss_ratio: 0.1,
        injured_units: [],
      });
    }
    const [x, y] = p.pos;
    const edge = Math.min(x, y, MAP.width - x, MAP.height - y);
    if (edge <= FLEE_MARGIN) return end({ type: 'fled' });
    if (this.tick >= MAX_TICKS) {
      const ratio = (u: Unit) => u.hp / u.maxHp;
      const [a, b] = [ratio(p), ratio(w)];
      return end(
        a > b
          ? { type: 'victory', experience: 30, gold: 12, drops: [] }
          : a < b
            ? {
                type: 'defeat',
                hp_recovery_ratio: 0.5,
                experience_loss_ratio: 0.1,
                injured_units: [],
              }
            : { type: 'draw' },
      );
    }
    return null;
  }
}
