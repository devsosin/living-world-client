import {
  UNIT_STATES,
  applyDelta,
  type BattleDelta,
  type BattleFrame,
  type BattleReplay,
  type BattleStartInfo,
  type DeltaUnit,
} from '@/domain/battle';
import { decodeDelta } from '@/infrastructure/realtime/decodeBattle';

/**
 * Deterministic synthetic battle for the render benchmark (dev only, never in the production
 * bundle: only `bench.html` imports it). It produces wire-shaped JSON like the server would
 * (`battle_frame`, and the compact `battle_delta`), so decoding costs are part of the measurement.
 */

const SPECIES = ['wolf', 'forest_boar', 'orc_scout'] as const;
const STATE_CODE = { idle: 0, moving: 1, attacking: 2, casting: 3, defeated: 4, fleeing: 5 };
const STATE_NAME = ['idle', 'moving', 'attacking', 'casting', 'defeated', 'fleeing'] as const;

export interface SyntheticSize {
  allied: number;
  hostile: number;
}

export const BENCH_SIZES: Record<string, SyntheticSize> = {
  '12v20': { allied: 12, hostile: 20 },
  '200v200': { allied: 200, hostile: 200 },
  '1000v1000': { allied: 1000, hostile: 1000 },
};

/** mulberry32: same seed, same battle. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class SyntheticBattle {
  readonly start: BattleStartInfo;
  private readonly rand = rng(1234);
  private readonly n: number;
  private readonly x: Float64Array;
  private readonly y: Float64Array;
  private readonly hp: Int32Array;
  private readonly maxHp: Int32Array;
  private readonly state: Uint8Array;
  private readonly side: Uint8Array;
  private tick = 0;
  private readonly sent: Int32Array;

  constructor(
    size: SyntheticSize,
    readonly battleId = 1,
    private readonly width = 48,
    private readonly height = 32,
  ) {
    this.n = size.allied + size.hostile;
    this.x = new Float64Array(this.n);
    this.y = new Float64Array(this.n);
    this.hp = new Int32Array(this.n);
    this.maxHp = new Int32Array(this.n);
    this.state = new Uint8Array(this.n);
    this.side = new Uint8Array(this.n);
    this.sent = new Int32Array(this.n * 4).fill(-1);
    const units: BattleStartInfo['units'] = [];
    for (let i = 0; i < this.n; i++) {
      const allied = i < size.allied;
      this.side[i] = allied ? 0 : 1;
      this.x[i] = allied ? 2 + this.rand() * 14 : width - 2 - this.rand() * 14;
      this.y[i] = 2 + this.rand() * (height - 4);
      this.maxHp[i] = this.hp[i] = 60 + Math.floor(this.rand() * 40);
      units.push({
        id: i === 0 ? 1 : 1000 + i,
        side: allied ? 'allied' : 'hostile',
        is_player: i === 0,
        max_hp: this.maxHp[i]!,
        max_mp: i === 0 ? 40 : 0,
        appearance:
          i === 0
            ? { job: 'adventurer', weapon_type: 'bow' }
            : { species: SPECIES[i % SPECIES.length]! },
      });
    }
    this.start = {
      battle_id: battleId,
      map: { width, height },
      tick_ms: 200,
      max_ticks: 100000,
      units,
      setting: { terrain: 'plain' },
    };
  }

  /** Advance one server tick; returns the changed slot indices and this tick's events. */
  private step() {
    this.tick += 1;
    const events: Record<string, unknown>[] = [];
    for (let i = 0; i < this.n; i++) {
      if (this.state[i] === STATE_CODE.defeated) continue;
      const r = this.rand();
      const dir = this.side[i] === 0 ? 1 : -1;
      if (r < 0.55) {
        this.state[i] = STATE_CODE.moving;
        this.x[i] = Math.min(
          this.width - 1,
          Math.max(1, this.x[i]! + dir * (0.3 + this.rand() * 0.5)),
        );
        this.y[i] = Math.min(this.height - 1, Math.max(1, this.y[i]! + (this.rand() - 0.5) * 0.8));
      } else if (r < 0.9) {
        this.state[i] = STATE_CODE.attacking;
        const t = Math.floor(this.rand() * this.n);
        if (t !== i && this.side[t] !== this.side[i] && this.state[t] !== STATE_CODE.defeated) {
          const hit = this.rand() < 0.8;
          const damage = hit ? 3 + Math.floor(this.rand() * 9) : 0;
          // A few attackers fire a skill that reports its own damage, so the bench draws skill bubbles and numbers (CLT-73, #283).
          if (this.rand() < 0.03)
            events.push({
              type: 'unit_skill_used',
              unit: i === 0 ? 1 : 1000 + i,
              skill: 'pack_hunt',
              target: t === 0 ? 1 : 1000 + t,
              tick: this.tick,
              damage: 12 + Math.floor(this.rand() * 20),
            });
          // Slow attrition, so a short run keeps most of the army alive.
          this.hp[t] = Math.max(0, this.hp[t]! - (damage >> 1));
          events.push({
            type: 'attacked',
            attacker: i === 0 ? 1 : 1000 + i,
            target: t === 0 ? 1 : 1000 + t,
            hit,
            damage,
            ...(hit && this.rand() < 0.05 ? { critical: true } : {}),
            target_hp: this.hp[t],
          });
          if (this.hp[t] === 0) {
            this.state[t] = STATE_CODE.defeated;
            events.push({ type: 'defeated', unit: t === 0 ? 1 : 1000 + t });
          }
        }
      } else {
        this.state[i] = STATE_CODE.idle;
      }
    }
    return events;
  }

  /** The next `battle_frame` as the wire carries it. */
  nextFrame(): string {
    return JSON.stringify({ kind: 'battle_frame', ...this.frameBody(this.step()) });
  }

  private frameBody(events: Record<string, unknown>[]) {
    const units = [];
    for (let i = 0; i < this.n; i++) {
      units.push({
        id: i === 0 ? 1 : 1000 + i,
        pos: [Math.round(this.x[i]! * 100) / 100, Math.round(this.y[i]! * 100) / 100],
        hp: this.hp[i],
        mp: i === 0 ? 40 : 0,
        state: STATE_NAME[this.state[i]!],
      });
    }
    return {
      battle_id: this.battleId,
      tick: this.tick,
      units,
      ...(events.length ? { events } : {}),
    };
  }

  /** A `battle_snapshot` of the next tick: the baseline a delta stream builds on (the server sends one on connect). */
  nextSnapshot(): string {
    const events = this.step();
    this.remember();
    return JSON.stringify({
      kind: 'battle_snapshot',
      start: this.start,
      frame: this.frameBody(events),
    });
  }

  private remember() {
    for (let i = 0; i < this.n; i++) {
      const o = i * 4;
      this.sent[o] = Math.round(this.x[i]! * 100);
      this.sent[o + 1] = Math.round(this.y[i]! * 100);
      this.sent[o + 2] = this.hp[i]!;
      this.sent[o + 3] = this.state[i]!;
    }
  }

  /** The next `battle_delta`: only the units that changed since the last one (events keep entity ids, as in `battle_frame`). */
  nextDelta(): string {
    const events = this.step();
    const units = [];
    for (let i = 0; i < this.n; i++) {
      const x = Math.round(this.x[i]! * 100);
      const y = Math.round(this.y[i]! * 100);
      const o = i * 4;
      if (
        this.sent[o] === x &&
        this.sent[o + 1] === y &&
        this.sent[o + 2] === this.hp[i] &&
        this.sent[o + 3] === this.state[i]
      )
        continue;
      this.sent[o] = x;
      this.sent[o + 1] = y;
      this.sent[o + 2] = this.hp[i]!;
      this.sent[o + 3] = this.state[i]!;
      units.push([i, x, y, this.hp[i], i === 0 ? 40 : 0, this.state[i]]);
    }
    return JSON.stringify({
      kind: 'battle_delta',
      battle_id: this.battleId,
      tick: this.tick,
      units,
      ...(events.length ? { events } : {}),
    });
  }

  /**
   * The whole fight as a stored replay (design/31 shape): tick 1 carries every unit (the stream's
   * baseline), later ticks are compact deltas, and a keyframe with every unit sits at 0 and each 25th tick.
   */
  recordReplay(ticks: number): BattleReplay {
    const first = JSON.parse(this.nextSnapshot()) as { frame: Record<string, unknown> };
    const rows = (f: BattleFrame): DeltaUnit[] =>
      f.units.map((u, i) => [
        i,
        Math.round(u.pos[0] * 100),
        Math.round(u.pos[1] * 100),
        u.hp,
        u.mp,
        UNIT_STATES.indexOf(u.state),
      ]);
    const asDelta = (f: BattleFrame, events = false): BattleDelta => ({
      battle_id: f.battle_id,
      tick: f.tick,
      units: rows(f),
      cd: [],
      events: events ? f.events : [],
    });
    const deltas: BattleDelta[] = [];
    const keyframes: BattleDelta[] = [];
    let frame: BattleFrame = {
      battle_id: this.battleId,
      tick: 1,
      units: (
        first.frame.units as {
          id: number;
          pos: [number, number];
          hp: number;
          mp: number;
          state: string;
        }[]
      ).map((u) => ({ ...u, cd: [], state: u.state as BattleFrame['units'][number]['state'] })),
      events: (first.frame.events as BattleFrame['events'] | undefined) ?? [],
    };
    keyframes.push({ ...asDelta(frame), tick: 0 });
    deltas.push(asDelta(frame, true));
    for (let t = 2; t <= ticks; t++) {
      const d = decodeDelta(JSON.parse(this.nextDelta()) as Record<string, unknown>)!;
      deltas.push(d);
      frame = applyDelta(this.start, frame, d);
      if (t % 25 === 0) keyframes.push(asDelta(frame));
    }
    return { start: this.start, keyframes, deltas };
  }
}
