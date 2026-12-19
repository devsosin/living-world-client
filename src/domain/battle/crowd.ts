import type { EntityId } from '../types';
import {
  EFFECT_WINDOW_MS,
  SKILL_BUBBLE_MS,
  popOf,
  popOffset,
  popText,
  type PopKind,
} from './animation';
import { eventFx, type FxId, type UnitLookup } from './fx';
import { FRAME_BUFFER_SIZE, TickClock } from './timeline';
import { DELTA_POSITION_SCALE } from './delta';
import {
  UNIT_STATES,
  type BattleDelta,
  type BattleFrame,
  type BattleStartInfo,
  type FrameEvent,
  type UnitState,
} from './types';

/**
 * Typed-array view of a battle for the canvas renderer (big fights: hundreds of units). It holds
 * the same confirmed server frames as the SVG path (`buildBattleView`), but per unit *slot* (index in
 * `start.units`) in flat arrays, so one display frame is a few loops over numbers instead of
 * building and diffing thousands of objects. Pure: no DOM, no React; the renderer only reads it.
 */

/** `UNIT_STATES` index of a state (the number the compact `battle_delta` also uses). */
export const STATE_CODE: Record<UnitState, number> = Object.fromEntries(
  UNIT_STATES.map((s, i) => [s, i]),
) as Record<UnitState, number>;

/** Server state of a slot, as the string `pickCell` takes. */
export const stateOfCode = (code: number): UnitState => UNIT_STATES[code] ?? 'idle';

const DEFEATED = STATE_CODE.defeated;

/** One confirmed tick in flat arrays; `present` is 0 for a unit missing from the frame (left the fight). */
export interface Snap {
  tick: number;
  present: Uint8Array;
  x: Float32Array;
  y: Float32Array;
  hp: Int32Array;
  mp: Int32Array;
  state: Uint8Array;
  /** 1 while a skill is on cooldown. */
  cooling: Uint8Array;
}

/** A hit to show an effect for; `startTick` is where its clock starts (the tick before it was reported). */
export interface HitRec {
  slot: number;
  startTick: number;
}

/** A skill's own effect (`fx_fireball`, `fx_arrow`) over its target. */
export interface SkillFxRec extends HitRec {
  id: FxId;
}

/** A floating combat text (damage, crit, miss) over its target. */
export interface PopRec extends HitRec {
  kind: PopKind;
  text: string;
  /** Sideways step in map units (see `popOffset`). */
  dx: number;
}

/** A skill-name bubble to show over its user. */
export interface SkillRec extends HitRec {
  skill: string;
}

/** Records kept at most, however many hits a big fight reports (the oldest go first). */
const MAX_RECORDS = 600;

function emptySnap(n: number, tick: number): Snap {
  return {
    tick,
    present: new Uint8Array(n),
    x: new Float32Array(n),
    y: new Float32Array(n),
    hp: new Int32Array(n),
    mp: new Int32Array(n),
    state: new Uint8Array(n),
    cooling: new Uint8Array(n),
  };
}

function copySnap(prev: Snap, tick: number): Snap {
  return {
    tick,
    present: prev.present.slice(),
    x: prev.x.slice(),
    y: prev.y.slice(),
    hp: prev.hp.slice(),
    mp: prev.mp.slice(),
    state: prev.state.slice(),
    cooling: prev.cooling.slice(),
  };
}

export class CrowdTimeline {
  readonly size: number;
  readonly tickMs: number;
  private readonly slotOf = new Map<EntityId, number>();
  private readonly unitOf: UnitLookup;
  private readonly snaps: Snap[] = [];
  private readonly clock: TickClock;
  private lastTick = -Infinity;

  /** Tick (minus one) at which each slot entered its current state; `-Infinity` = long ago (shown fallen). */
  readonly stateSince: Float64Array;
  /** Start tick of each slot's latest hit, `NaN` when none. */
  readonly hitStart: Float64Array;
  hits: HitRec[] = [];
  /** Healing the server confirmed (`healed`): drawn with the `fx_heal` sheet. */
  heals: HitRec[] = [];
  /** Effects of skills that have their own art, drawn like hits. */
  skillFx: SkillFxRec[] = [];
  pops: PopRec[] = [];
  skills: SkillRec[] = [];

  /** The blended positions of the last `sample()`, by slot. */
  readonly x: Float32Array;
  readonly y: Float32Array;
  /** The newest frame at or before the sampled tick (hp, state, presence), or null before any frame. */
  cur: Snap | null = null;
  /** Fractional tick of the last `sample()`. */
  renderTick = 0;

  constructor(start: BattleStartInfo) {
    this.size = start.units.length;
    this.tickMs = start.tick_ms;
    start.units.forEach((u, i) => this.slotOf.set(u.id, i));
    this.unitOf = (id) => start.units[this.slotOf.get(id) ?? -1];
    this.clock = new TickClock(start.tick_ms);
    this.stateSince = new Float64Array(this.size).fill(-Infinity);
    this.hitStart = new Float64Array(this.size).fill(Number.NaN);
    this.x = new Float32Array(this.size);
    this.y = new Float32Array(this.size);
  }

  slot(id: EntityId): number | undefined {
    return this.slotOf.get(id);
  }

  /** Take in one frame (ticks must grow; an older or repeated one is ignored). `at` is its arrival, monotonic ms. */
  ingest(frame: BattleFrame, at: number): void {
    if (frame.tick <= this.lastTick) return;
    const prev = this.snaps.at(-1) ?? null;
    this.lastTick = frame.tick;
    this.clock.push(frame.tick, at);
    const snap = emptySnap(this.size, frame.tick);
    for (const u of frame.units) {
      const i = this.slotOf.get(u.id);
      if (i === undefined) continue;
      const code = STATE_CODE[u.state];
      snap.present[i] = 1;
      snap.x[i] = u.pos[0];
      snap.y[i] = u.pos[1];
      snap.hp[i] = u.hp;
      snap.mp[i] = u.mp;
      snap.state[i] = code;
      snap.cooling[i] = u.cd.length > 0 ? 1 : 0;
      if (!prev || !prev.present[i] || prev.state[i] !== code) {
        // Fallen from the very first frame we have (a resync): it fell earlier, show it fallen.
        this.stateSince[i] = !prev && code === DEFEATED ? -Infinity : frame.tick - 1;
      }
    }
    this.recordEvents(frame.events, frame.tick);
    this.snaps.push(snap);
    if (this.snaps.length > FRAME_BUFFER_SIZE) this.snaps.shift();
  }

  /**
   * Take in a compact delta straight into flat arrays: the previous snapshot is copied (a few typed-array
   * copies) and only the changed rows are written, so a 2000-unit tick costs a memcpy plus the changes
   * instead of rebuilding frame objects. Same rules as `ingest`; used by the replay player, which has
   * the whole record in memory. The first delta must list every unit (a keyframe).
   */
  ingestDelta(delta: BattleDelta, at: number): void {
    if (delta.tick <= this.lastTick) return;
    const prev = this.snaps.at(-1) ?? null;
    this.lastTick = delta.tick;
    this.clock.push(delta.tick, at);
    const snap = prev ? copySnap(prev, delta.tick) : emptySnap(this.size, delta.tick);
    for (const [slot, x, y, hp, mp, code] of delta.units) {
      if (slot < 0 || slot >= this.size) continue;
      snap.present[slot] = 1;
      snap.x[slot] = x / DELTA_POSITION_SCALE;
      snap.y[slot] = y / DELTA_POSITION_SCALE;
      snap.hp[slot] = hp;
      snap.mp[slot] = mp;
      // A state code from a newer server is shown as idle, like an unknown state name in a frame.
      const state = code >= 0 && code < UNIT_STATES.length ? code : 0;
      snap.state[slot] = state;
      if (!prev || !prev.present[slot] || prev.state[slot] !== state)
        this.stateSince[slot] = !prev && state === DEFEATED ? -Infinity : delta.tick - 1;
    }
    for (const [slot, cd] of delta.cd) {
      if (slot >= 0 && slot < this.size) snap.cooling[slot] = cd.length > 0 ? 1 : 0;
    }
    this.recordEvents(delta.events, delta.tick);
    this.snaps.push(snap);
    if (this.snaps.length > FRAME_BUFFER_SIZE) this.snaps.shift();
  }

  private recordEvents(events: readonly FrameEvent[], tick: number): void {
    let n = 0;
    for (const e of events) {
      if (e.type === 'unit_skill_used') {
        const user = this.slotOf.get(e.unit);
        if (user !== undefined)
          this.skills.push({ slot: user, startTick: tick - 1, skill: e.skill });
      }
      for (const fx of eventFx(e, this.unitOf)) {
        if (fx.id === 'fx_hit' || fx.id === 'fx_heal') continue; // kept in `hits` / `heals`
        const slot = this.slotOf.get(fx.target);
        if (slot !== undefined) this.skillFx.push({ slot, startTick: tick - 1, id: fx.id });
      }
      const pop = popOf(e);
      if (!pop) continue;
      const slot = this.slotOf.get(pop.target);
      if (slot === undefined) continue;
      if (e.type === 'attacked' && e.hit) {
        this.hitStart[slot] = tick - 1;
        this.hits.push({ slot, startTick: tick - 1 });
      }
      if (e.type === 'healed') this.heals.push({ slot, startTick: tick - 1 });
      this.pops.push({
        slot,
        startTick: tick - 1,
        kind: pop.kind,
        text: popText(pop.kind, pop.amount),
        dx: popOffset(n++),
      });
    }
    if (this.hits.length > MAX_RECORDS) this.hits = this.hits.slice(-MAX_RECORDS);
    if (this.heals.length > MAX_RECORDS) this.heals = this.heals.slice(-MAX_RECORDS);
    if (this.skillFx.length > MAX_RECORDS) this.skillFx = this.skillFx.slice(-MAX_RECORDS);
    if (this.pops.length > MAX_RECORDS) this.pops = this.pops.slice(-MAX_RECORDS);
    if (this.skills.length > MAX_RECORDS) this.skills = this.skills.slice(-MAX_RECORDS);
  }

  /**
   * Blend the two buffered frames around the render tick for local time `now` (same timeline and
   * delay as `useBattleSample`). Returns false before the first frame.
   */
  sample(now: number): boolean {
    const tick = this.clock.renderTick(now);
    const first = this.snaps[0];
    if (tick === null || !first) return false;
    this.renderTick = tick;
    let a: Snap | null = null;
    let b: Snap = first;
    let t = 1;
    if (tick > first.tick) {
      const i = this.snaps.findIndex((s) => s.tick >= tick);
      if (i < 0) {
        b = this.snaps[this.snaps.length - 1]!;
        a = this.snaps.at(-2) ?? null;
      } else {
        a = this.snaps[i - 1]!;
        b = this.snaps[i]!;
        t = (tick - a.tick) / (b.tick - a.tick);
      }
    }
    this.cur = b;
    const k = Math.min(1, Math.max(0, t));
    for (let i = 0; i < this.size; i++) {
      if (!b.present[i]) continue;
      if (a && a.present[i]) {
        this.x[i] = a.x[i]! + (b.x[i]! - a.x[i]!) * k;
        this.y[i] = a.y[i]! + (b.y[i]! - a.y[i]!) * k;
      } else {
        this.x[i] = b.x[i]!;
        this.y[i] = b.y[i]!;
      }
    }
    // Forget effects that played out.
    const alive = (r: HitRec) => (tick - r.startTick) * this.tickMs < EFFECT_WINDOW_MS;
    if (this.hits.length && !alive(this.hits[0]!)) this.hits = this.hits.filter(alive);
    if (this.heals.length && !alive(this.heals[0]!)) this.heals = this.heals.filter(alive);
    if (this.skillFx.length && !alive(this.skillFx[0]!)) this.skillFx = this.skillFx.filter(alive);
    if (this.pops.length && !alive(this.pops[0]!)) this.pops = this.pops.filter(alive);
    const bubbleAlive = (r: HitRec) => (tick - r.startTick) * this.tickMs < SKILL_BUBBLE_MS;
    if (this.skills.length && !bubbleAlive(this.skills[0]!))
      this.skills = this.skills.filter(bubbleAlive);
    return true;
  }

  /** Ms on the tick timeline since the slot entered its state (`Infinity` = long ago). */
  sinceMs(slot: number): number {
    const s = this.stateSince[slot]!;
    return s === -Infinity ? Infinity : Math.max(0, (this.renderTick - s) * this.tickMs);
  }

  /** Ms since the slot was last hit, or undefined when not within the effect window. */
  hitSinceMs(slot: number): number | undefined {
    const h = this.hitStart[slot]!;
    if (Number.isNaN(h)) return undefined;
    const ms = Math.max(0, (this.renderTick - h) * this.tickMs);
    return ms < EFFECT_WINDOW_MS ? ms : undefined;
  }
}
