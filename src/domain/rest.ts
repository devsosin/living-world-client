import { maxVitals, type Character } from './character';
import type { MapPoint, GameMap } from './map';
import type { MoveMode } from './path';
import type { GameSeconds, LocationId } from './types';

/** `settlement` (거점) or `field` (야외); unknown values possible. */
export type RestPlace = string;

/** Snapshot `rest`: present only while the character is resting. HP/MP in the snapshot are the recovered values so far. */
export interface Rest {
  place: RestPlace;
  started_at_seconds: GameSeconds;
  /** Game second at which HP and MP are full; the server ends the rest then. */
  full_at_seconds: GameSeconds;
}

/** `rest_ended.reason`: `completed` (full), `moved` (set out), `battle` (interrupted); unknown values possible. */
export type RestEndReason = string;

/** `defeat` · `fled` · `draw` · `low_hp` (won with HP under 30%); unknown values possible. */
export type PauseReason = string;

/** Snapshot `paused_move`: a move the server stopped after a battle and asks the player about. */
export interface PausedMove {
  reason: PauseReason;
  /** Named destination of a location move; absent for a point move. */
  destination?: LocationId;
  target: MapPoint;
  mode: MoveMode;
}

const PLACE_LABELS: Record<string, string> = { settlement: '거점', field: '야외' };

const PAUSE_REASON_TEXT: Record<string, string> = {
  defeat: '싸움에서 져서 성문으로 돌아왔다.',
  fled: '싸움에서 달아났다.',
  draw: '승부가 나지 않고 싸움이 끝났다.',
  low_hp: '이겼지만 체력이 너무 낮다.',
};

/** Why the move stopped; unknown reasons get a generic line. */
export function pauseReasonText(reason: PauseReason): string {
  return PAUSE_REASON_TEXT[reason] ?? '이동이 멈췄다.';
}

/** "아르덴 성문" for a named destination, else the target coordinates. */
export function pausedDestinationLabel(p: PausedMove, map: GameMap): string {
  if (p.destination)
    return map.locations.find((l) => l.id === p.destination)?.name ?? p.destination;
  return `(${Math.round(p.target.x)}, ${Math.round(p.target.y)})`;
}

/** Whole game minutes left, rounded up; never negative. */
export function minutesLeft(fullAt: GameSeconds, now: GameSeconds): number {
  return Math.max(0, Math.ceil((fullAt - now) / 60));
}

/** "휴식 중 (거점) · 가득 참까지 12분"; "곧 가득 참" when under a minute is left. */
export function restText(rest: Rest, now: GameSeconds): string {
  const place = PLACE_LABELS[rest.place] ?? rest.place;
  const left = minutesLeft(rest.full_at_seconds, now);
  return `휴식 중 (${place}) · ${left > 0 ? `가득 참까지 ${left}분` : '곧 가득 참'}`;
}

/**
 * Display-only interpolation between snapshots: a straight line from the snapshot's value (read at
 * `from`) to `max` at `fullAt`. The next snapshot replaces it; the server decides the real value.
 */
export function restedValue(
  value: number,
  max: number,
  from: GameSeconds,
  fullAt: GameSeconds,
  now: GameSeconds,
): number {
  if (value >= max) return value;
  if (fullAt <= from) return max;
  const share = Math.min(1, Math.max(0, (now - from) / (fullAt - from)));
  return Math.min(max, Math.floor(value + (max - value) * share));
}

/** HP/MP to draw: interpolated while resting, the snapshot's own values otherwise. */
export function shownVitals(
  c: Pick<Character, 'hp' | 'mp' | 'stats' | 'effective_stats'>,
  rest: Rest | null | undefined,
  from: GameSeconds,
  now: GameSeconds,
): { hp: number; mp: number } {
  if (!rest) return { hp: c.hp, mp: c.mp };
  const max = maxVitals(c);
  return {
    hp: restedValue(c.hp, max.max_hp, from, rest.full_at_seconds, now),
    mp: restedValue(c.mp, max.max_mp, from, rest.full_at_seconds, now),
  };
}

/** Unit HP to draw: interpolated toward `full_at_seconds` while the character rests (units rest with them), else the snapshot value. */
export function shownUnitHp(
  unit: { hp: number; stats: { max_hp: number } },
  rest: Rest | null | undefined,
  from: GameSeconds,
  now: GameSeconds,
): number {
  if (!rest) return unit.hp;
  return restedValue(unit.hp, unit.stats.max_hp, from, rest.full_at_seconds, now);
}
