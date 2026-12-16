import type { EntityId } from '../types';
import type { UnitAnimation } from './sprites';
import type { BattleFrame, Vec2 } from './types';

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
  id: 'fx_hit';
  target: EntityId;
  /** Where the target stood in the frame of the hit. */
  pos: Vec2;
  elapsedMs: number;
}

/** Hits (`attacked` with `hit`) of the recent frames that are still within the effect window. */
export function hitEffects(
  history: readonly BattleFrame[],
  current: BattleFrame,
  renderTick: number,
  tickMs: number,
): HitEffect[] {
  const out: HitEffect[] = [];
  for (const f of upTo(history, current)) {
    const ms = sinceMs(renderTick, f.tick - 1, tickMs);
    if (ms >= EFFECT_WINDOW_MS) continue;
    f.events.forEach((e, i) => {
      if (e.type !== 'attacked' || !e.hit) return;
      const pos = f.units.find((u) => u.id === e.target)?.pos;
      if (pos)
        out.push({
          key: `${f.tick}:${i}:${e.target}`,
          id: 'fx_hit',
          target: e.target,
          pos,
          elapsedMs: ms,
        });
    });
  }
  return out;
}

/** A critical hit's number, floated over its target for a moment. */
export interface CritPop {
  key: string;
  target: EntityId;
  /** Where the target stood in the frame of the hit. */
  pos: Vec2;
  damage: number;
  elapsedMs: number;
}

/** Critical hits (`attacked` with `critical`) of the recent frames still within the effect window. */
export function critPops(
  history: readonly BattleFrame[],
  current: BattleFrame,
  renderTick: number,
  tickMs: number,
): CritPop[] {
  const out: CritPop[] = [];
  for (const f of upTo(history, current)) {
    const ms = sinceMs(renderTick, f.tick - 1, tickMs);
    if (ms >= EFFECT_WINDOW_MS) continue;
    f.events.forEach((e, i) => {
      if (e.type !== 'attacked' || !e.hit || !e.critical) return;
      const pos = f.units.find((u) => u.id === e.target)?.pos;
      if (pos)
        out.push({
          key: `${f.tick}:${i}:${e.target}`,
          target: e.target,
          pos,
          damage: e.damage,
          elapsedMs: ms,
        });
    });
  }
  return out;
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
