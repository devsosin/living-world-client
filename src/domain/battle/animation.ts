import type { EntityId } from '../types';
import { eventFx, type FxId, type UnitLookup } from './fx';
import type { UnitAnimation } from './sprites';
import type { BattleFrame, FrameEvent, Vec2 } from './types';

/**
 * Animation timing from the frames the server sent. Everything here reads confirmed frames
 * (state per tick, `attacked` events); the client only chooses which picture goes with them.
 * An event that belongs to tick N happened during the interval N-1 -> N, so its clock starts at N-1.
 */

/** A hit effect or hit reaction is kept this long (ms on the tick timeline), longer than any sheet. */
export const EFFECT_WINDOW_MS = 1000;

/** A skill-name bubble stays up this long (ms on the tick timeline), long enough to read. */
export const SKILL_BUBBLE_MS = 1600;

/** Frames up to and including `current`, oldest first (the buffer may hold newer ones). */
function upTo(history: readonly BattleFrame[], current: BattleFrame): BattleFrame[] {
  const seen = history.filter((f) => f.tick < current.tick);
  return [...seen, current];
}

const sinceMs = (renderTick: number, startTick: number, tickMs: number) =>
  Math.max(0, (renderTick - startTick) * tickMs);

/** The tick on the timeline at which the picture currently is. */
export function renderTickOf(
  previous: BattleFrame | null,
  current: BattleFrame,
  t: number,
): number {
  if (!previous) return current.tick;
  const k = Math.min(1, Math.max(0, t));
  return previous.tick + (current.tick - previous.tick) * k;
}

/** State timing of one unit: how long it has been in its state and how long since it was last hit. */
export function unitAnimation(
  id: EntityId,
  history: readonly BattleFrame[],
  current: BattleFrame,
  renderTick: number,
  tickMs: number,
): UnitAnimation | null {
  const frames = upTo(history, current);
  const state = current.units.find((u) => u.id === id)?.state;
  if (!state) return null;
  let first = current;
  let truncated = true;
  for (let i = frames.length - 2; i >= 0; i--) {
    const f = frames[i]!;
    if (f.units.find((u) => u.id === id)?.state !== state) {
      truncated = false;
      break;
    }
    first = f;
  }
  // Seen defeated from the very first frame we have (a resync): it fell earlier, show it fallen.
  const long = truncated && state === 'defeated';
  let hitSinceMs: number | undefined;
  for (const f of frames) {
    if (f.events.some((e) => e.type === 'attacked' && e.hit && e.target === id)) {
      const ms = sinceMs(renderTick, f.tick - 1, tickMs);
      hitSinceMs = ms < EFFECT_WINDOW_MS ? ms : undefined;
    }
  }
  return {
    state,
    sinceMs: long ? Number.POSITIVE_INFINITY : sinceMs(renderTick, first.tick - 1, tickMs),
    ...(hitSinceMs === undefined ? {} : { hitSinceMs }),
  };
}

/** A hit effect to draw on a unit. */
export interface HitEffect {
  /** Stable across renders so the effect keeps its place while it plays. */
  key: string;
  /** Effect sheet id. */
  id: FxId;
  target: EntityId;
  /** Where the target stood in the frame of the hit. */
  pos: Vec2;
  elapsedMs: number;
}

/** Hit sparks, heals, skill effects and arrows of the recent frames that are still within the effect window. `unitOf` tells which shooters fire arrows. */
export function hitEffects(
  history: readonly BattleFrame[],
  current: BattleFrame,
  renderTick: number,
  tickMs: number,
  unitOf: UnitLookup = () => undefined,
): HitEffect[] {
  const out: HitEffect[] = [];
  for (const f of upTo(history, current)) {
    const ms = sinceMs(renderTick, f.tick - 1, tickMs);
    if (ms >= EFFECT_WINDOW_MS) continue;
    f.events.forEach((e, i) => {
      for (const fx of eventFx(e, unitOf)) {
        const pos = f.units.find((u) => u.id === fx.target)?.pos;
        if (pos)
          out.push({
            key: `${f.tick}:${i}:${fx.id}:${fx.target}`,
            id: fx.id,
            target: fx.target,
            pos,
            elapsedMs: ms,
          });
      }
    });
  }
  return out;
}

/** Which floating number a hit shows: a plain hit, a critical hit, or a miss. */
export type PopKind = 'hit' | 'crit' | 'miss' | 'heal' | 'skill';

/** The text floated over a target for one `attacked` event (never decides anything, only words the server's numbers). */
export function popText(kind: PopKind, damage: number): string {
  if (kind === 'miss') return '빗나감';
  if (kind === 'heal') return `힐 +${damage}`;
  if (kind === 'skill') return `-${damage}`;
  return kind === 'crit' ? `치명타 -${damage}` : `-${damage}`;
}

/** Floating combat text: one number over the target of an `attacked` event, rising and fading. */
export interface DamagePop {
  key: string;
  target: EntityId;
  /** Where the target stood in the frame of the hit. */
  pos: Vec2;
  kind: PopKind;
  text: string;
  /** Sideways step in map units, so several hits on one target in a tick do not print on top of each other. */
  dx: number;
  elapsedMs: number;
}

/** Most floating texts drawn at once in the field view (the newest win). */
export const MAX_POPS = 16;

/** `dx` of the n-th pop of a frame: 0, +0.7, -0.7, 0, ... */
export const popOffset = (n: number): number => [0, 0.7, -0.7][n % 3]!;

/**
 * The floating number one event earns, or null: a hit, crit, miss or heal, or the damage a skill reports
 * (`skill_used` / `unit_skill_used` with `damage` and a `target`; a skill that dealt none floats nothing).
 */
export function popOf(e: FrameEvent): { target: EntityId; kind: PopKind; amount: number } | null {
  switch (e.type) {
    case 'attacked':
      return {
        target: e.target,
        kind: !e.hit ? 'miss' : e.critical ? 'crit' : 'hit',
        amount: e.damage,
      };
    case 'healed':
      return { target: e.target, kind: 'heal', amount: e.amount };
    case 'skill_used':
    case 'unit_skill_used':
      return e.target !== undefined && (e.damage ?? 0) > 0
        ? { target: e.target, kind: 'skill', amount: e.damage! }
        : null;
    default:
      return null;
  }
}

/** Floating texts (hit damage, crit, miss) of the recent frames still within the effect window, newest `MAX_POPS`. */
export function damagePops(
  history: readonly BattleFrame[],
  current: BattleFrame,
  renderTick: number,
  tickMs: number,
): DamagePop[] {
  const out: DamagePop[] = [];
  for (const f of upTo(history, current)) {
    const ms = sinceMs(renderTick, f.tick - 1, tickMs);
    if (ms >= EFFECT_WINDOW_MS) continue;
    let n = 0;
    f.events.forEach((e, i) => {
      const pop = popOf(e);
      if (!pop) return;
      const pos = f.units.find((u) => u.id === pop.target)?.pos;
      if (!pos) return;
      const { kind, amount } = pop;
      out.push({
        key: `${f.tick}:${i}:${pop.target}`,
        target: pop.target,
        pos,
        kind,
        text: popText(kind, amount),
        dx: popOffset(n++),
        elapsedMs: ms,
      });
    });
  }
  return out.length > MAX_POPS ? out.slice(-MAX_POPS) : out;
}

/** The name of a skill a unit just used (`unit_skill_used`), shown as a bubble over the user. */
export interface SkillBubble {
  key: string;
  unit: EntityId;
  skill: string;
  /** Where the user stood in the frame of the event. */
  pos: Vec2;
  elapsedMs: number;
}

/** `unit_skill_used` events of the recent frames still within the bubble window. */
export function skillBubbles(
  history: readonly BattleFrame[],
  current: BattleFrame,
  renderTick: number,
  tickMs: number,
): SkillBubble[] {
  const out: SkillBubble[] = [];
  for (const f of upTo(history, current)) {
    const ms = sinceMs(renderTick, f.tick - 1, tickMs);
    if (ms >= SKILL_BUBBLE_MS) continue;
    f.events.forEach((e, i) => {
      if (e.type !== 'unit_skill_used') return;
      const pos = f.units.find((u) => u.id === e.unit)?.pos;
      if (pos)
        out.push({
          key: `${f.tick}:${i}:${e.unit}`,
          unit: e.unit,
          skill: e.skill,
          pos,
          elapsedMs: ms,
        });
    });
  }
  return out;
}
