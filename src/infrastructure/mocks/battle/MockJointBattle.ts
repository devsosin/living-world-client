import type {
  BattleActionCandidate,
  BattleEnd,
  BattleFrame,
  BattleInputDraft,
  BattleStartInfo,
  FrameEvent,
  FrameUnit,
  PartyContribution,
  Vec2,
} from '@/domain/battle';
import type { EntityId } from '@/domain/types';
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
  TICK_MS,
} from './battleRules';
import type { Step } from './MockBattle';

/** One member of the mock joint battle: the character id and the battle unit that stands for it. */
export interface JointMember {
  character: EntityId;
  unit: EntityId;
  maxHp: number;
  job: string;
}

interface Unit extends FrameUnit {
  maxHp: number;
  side: 'allied' | 'hostile';
  member?: JointMember;
  dealt: number;
  taken: number;
  away: boolean;
}

const FOE_IDS = [11, 12, 13] as const;

/**
 * Deterministic joint battle for dev and tests (D-188): the viewer plus `members - 1` party members
 * against wolves. Party members fight on autopilot; only the viewer's unit takes inputs, like the
 * server which applies an input to the requesting character's own unit. Ends with the server's
 * `battle_ended.party` summary (D-189) built from the damage tallies. Nothing here ships to production.
 */
export class MockJointBattle {
  readonly start: BattleStartInfo;
  private readonly rng: () => number;
  private tick = 0;
  private finished = false;
  private moveTarget: Vec2 | null = null;
  private guardTicks = 0;
  private queue: BattleInputDraft[] = [];
  private units: Unit[];

  constructor(
    readonly battleId: number,
    readonly members: readonly JointMember[],
    /** The viewing character (index 0 of `members` by default). */
    private readonly me: EntityId = members[0]!.character,
    foes = 2,
    seed = 3,
  ) {
    this.rng = createRng(seed);
    const players: Unit[] = members.map((m, i) => ({
      id: m.unit,
      pos: [4, 4 + (i * 8) / Math.max(1, members.length - 1 || 1)] as Vec2,
      hp: m.maxHp,
      maxHp: m.maxHp,
      mp: 20,
      cd: [],
      state: 'idle',
      side: 'allied',
      member: m,
      dealt: 0,
      taken: 0,
      away: false,
    }));
    const wolves: Unit[] = FOE_IDS.slice(0, foes).map((id, i) => ({
      id,
      pos: [19, 5 + i * 5] as Vec2,
      hp: 40,
      maxHp: 40,
      mp: 0,
      cd: [],
      state: 'idle',
      side: 'hostile',
      dealt: 0,
      taken: 0,
      away: false,
    }));
    this.units = [...players, ...wolves];
    this.start = {
      battle_id: battleId,
      map: { ...MAP },
      tick_ms: TICK_MS,
      max_ticks: MAX_TICKS,
      units: this.units.map((u) => ({
        id: u.id,
        side: u.side,
        is_player: !!u.member,
        ...(u.member ? { owner: u.member.character } : {}),
        max_hp: u.maxHp,
        max_mp: u.member ? 20 : 0,
        appearance: u.member ? { job: u.member.job } : { species: 'wolf' },
      })),
    };
  }

  get ended(): boolean {
    return this.finished;
  }

  get currentTick(): number {
    return this.tick;
  }

  private get mine(): Unit {
    return this.units.find((u) => u.member?.character === this.me)!;
  }

  private foesOf(u: Unit): Unit[] {
    return this.units.filter((o) => o.side !== u.side && o.hp > 0 && !o.away);
  }

  private nearest(u: Unit): Unit | undefined {
    return this.foesOf(u).sort((a, b) => dist(u.pos, a.pos) - dist(u.pos, b.pos))[0];
  }

  /** The viewer's own candidates; other members' are theirs alone. */
  private candidates(): BattleActionCandidate[] {
    if (this.finished) return [];
    const foe = this.nearest(this.mine);
    const me = this.mine;
    const fireball = {
      action_id: 'use_skill' as const,
      skill_id: 'fireball',
      ...(foe ? { targets: [foe.id] } : {}),
    };
    const onCd = (s: string) => me.cd.some((c) => c.skill === s);
    return [
      !foe
        ? { ...fireball, enabled: false, reason: 'TARGET_NOT_FOUND' as never }
        : onCd('fireball')
          ? { ...fireball, enabled: false, reason: 'ON_COOLDOWN' }
          : me.mp < FIREBALL.mp
            ? { ...fireball, enabled: false, reason: 'NOT_ENOUGH_MP' }
            : dist(me.pos, foe.pos) > FIREBALL.range
              ? { ...fireball, enabled: false, reason: 'OUT_OF_RANGE' }
              : { ...fireball, enabled: true },
      onCd('guard')
        ? { action_id: 'use_skill', skill_id: 'guard', enabled: false, reason: 'ON_COOLDOWN' }
        : { action_id: 'use_skill', skill_id: 'guard', enabled: true },
    ];
  }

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
        // Party members play on autopilot; only the viewer's own unit takes inputs.
        ...(u.member && u.id !== this.mine.id ? { autopilot: true } : {}),
      })),
      events,
      available_actions: this.candidates(),
    };
  }

  submit(input: BattleInputDraft): BattleInputResult {
    if (this.finished) return rejected('BATTLE_ENDED', '전투가 이미 끝났다.', 0);
    if (!isValidInput(input)) return rejected('INVALID_ACTION', '잘못된 전투 입력', 0);
    if (input.action_id === 'tame') return rejected('INVALID_ACTION', '이 전투에서는 포획 없음', 0);
    if (input.action_id === 'use_skill') {
      const c = this.candidates().find((x) => x.skill_id === input.skill_id);
      if (!c) return rejected('INVALID_ACTION', '알 수 없는 스킬', 0);
      if (!c.enabled) return rejected((c.reason ?? 'INVALID_ACTION') as never, '쓸 수 없다', 0);
    }
    this.queue.push(input);
    return accepted(this.battleId, this.tick + 1);
  }

  step(): Step {
    this.tick += 1;
    const events: FrameEvent[] = [];
    const me = this.mine;
    for (const u of this.units) {
      u.cd = u.cd.map((c) => ({ ...c, ticks: c.ticks - 1 })).filter((c) => c.ticks > 0);
      if (!u.away) u.state = u.hp === 0 ? 'defeated' : 'idle';
    }
    let acted = false;
    for (const input of this.queue.splice(0)) {
      if (input.action_id === 'move_unit') {
        this.moveTarget = [Math.min(MAP.width, input.to.x), Math.min(MAP.height, input.to.y)];
      } else if (input.action_id === 'set_auto') this.moveTarget = null;
      else if (input.action_id === 'use_skill' && !acted && me.hp > 0) {
        acted = true;
        if (input.skill_id === 'guard') {
          me.cd.push({ skill: 'guard', ticks: GUARD.cooldownTicks });
          this.guardTicks = GUARD.durationTicks;
          events.push({ type: 'skill_used', unit: me.id, skill: 'guard' });
        } else {
          const foe = this.units.find((u) => u.id === input.target_id);
          if (foe && foe.hp > 0) {
            me.mp -= FIREBALL.mp;
            me.cd.push({ skill: 'fireball', ticks: FIREBALL.cooldownTicks });
            const dmg = Math.min(foe.hp, FIREBALL.damage);
            foe.hp -= dmg;
            me.dealt += dmg;
            foe.taken += dmg;
            me.state = 'casting';
            events.push({
              type: 'skill_used',
              unit: me.id,
              skill: 'fireball',
              target: foe.id,
              damage: dmg,
            });
          }
        }
      }
    }
    for (const u of this.units) {
      if (u.hp === 0 || u.away) continue;
      const foe = this.nearest(u);
      if (!foe) continue;
      const mineSteering = u === me && this.moveTarget;
      if (mineSteering) {
        if (u.state !== 'casting') {
          u.pos = stepToward(u.pos, this.moveTarget!, MOVE_PER_TICK);
          u.state = 'moving';
          if (dist(u.pos, this.moveTarget!) < 1e-9) this.moveTarget = null;
        }
        continue;
      }
      if (u.state === 'casting') continue;
      if (dist(u.pos, foe.pos) > MELEE_RANGE) {
        u.pos = stepToward(u.pos, foe.pos, MOVE_PER_TICK);
        u.state = 'moving';
      } else if (!(u === me && acted)) {
        const hit = this.rng() < HIT_CHANCE;
        const base = u.side === 'allied' ? ATTACK_DAMAGE.player : ATTACK_DAMAGE.wolf;
        const raw = foe === me && this.guardTicks > 0 ? Math.ceil(base * GUARD.damageRatio) : base;
        const dmg = hit ? Math.min(foe.hp, raw) : 0;
        foe.hp -= dmg;
        u.dealt += dmg;
        foe.taken += dmg;
        u.state = 'attacking';
        events.push({
          type: 'attacked',
          attacker: u.id,
          target: foe.id,
          hit,
          damage: dmg,
          target_hp: foe.hp,
        });
      }
    }
    this.guardTicks = Math.max(0, this.guardTicks - 1);
    // Only the viewer can leave by the edge (party members stay on autopilot).
    const [x, y] = me.pos;
    if (
      me.hp > 0 &&
      Math.min(x, y, MAP.width - x, MAP.height - y) <= FLEE_MARGIN &&
      this.moveTarget
    ) {
      me.away = true;
      me.state = 'withdrawn';
      this.moveTarget = null;
    }
    for (const u of this.units) {
      if (u.hp === 0 && u.state !== 'defeated') {
        u.state = 'defeated';
        events.push({ type: 'defeated', unit: u.id });
      }
    }
    return { frame: this.frame(events), end: this.resolve() };
  }

  private party(victory: boolean): NonNullable<BattleEnd['party']> {
    const contributions: PartyContribution[] = this.members.map((m) => {
      const u = this.units.find((x) => x.id === m.unit)!;
      const participated = u.dealt > 0 || u.taken > 0;
      const won = victory && u.hp > 0 && !u.away;
      return {
        character: m.character,
        damage_dealt: u.dealt,
        damage_taken: u.taken,
        participated,
        outcome: u.hp === 0 ? 'fell' : u.away ? 'fled' : won ? 'won' : 'draw',
        ...(won && participated
          ? { reward: { experience: 18, gold: 7, drops: ['wolf_pelt'] } }
          : {}),
      };
    });
    return { sharers: this.members.length, contributions };
  }

  private resolve(): BattleEnd | null {
    const players = this.units.filter((u) => u.member);
    const foes = this.units.filter((u) => u.side === 'hostile');
    const done = (result: BattleEnd['result'], reward?: boolean): BattleEnd => {
      this.finished = true;
      const party = this.party(!!reward);
      const mine = party.contributions.find((c) => c.character === this.me);
      return {
        battle_id: this.battleId,
        tick: this.tick,
        result,
        tamed: [],
        replay_available: true,
        party: {
          ...party,
          ...(reward && mine?.participated
            ? { my_reward: { experience: 18, gold: 7, drops: ['wolf_pelt'] } }
            : {}),
        },
      };
    };
    if (foes.every((f) => f.hp === 0)) {
      const out = this.mine.away;
      return out
        ? done({ type: 'fled' })
        : done({ type: 'victory', experience: 54, gold: 21, drops: ['wolf_pelt'] }, true);
    }
    if (players.every((p) => p.hp === 0 || p.away)) {
      return this.mine.away
        ? done({ type: 'fled' })
        : done({
            type: 'defeat',
            hp_recovery_ratio: 0.5,
            experience_loss_ratio: 0.1,
            injured_units: [],
          });
    }
    if (this.tick >= MAX_TICKS) return done({ type: 'draw' });
    return null;
  }
}
