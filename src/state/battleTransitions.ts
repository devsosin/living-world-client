import type {
  BattleDelta,
  BattleEnd,
  BattleFrame,
  BattleMessage,
  BattleStartInfo,
  TameAttempt,
} from '@/domain/battle';
import { FRAME_BUFFER_SIZE, applyDelta, tameAttemptsOf, type TimedFrame } from '@/domain/battle';

/** `idle` no battle; `active` frames are flowing; `ended` result shown until `clear()`. */
export type BattlePhase = 'idle' | 'active' | 'ended';

/** The server's battle data as the store holds it. Replaced wholesale, never edited locally. */
export interface BattleData {
  phase: BattlePhase;
  start: BattleStartInfo | null;
  /** The frame before `current`, for interpolation; null right after start or a resync. */
  previous: BattleFrame | null;
  current: BattleFrame | null;
  /** Monotonic ms when `current` arrived (view animates `previous → current` from here). */
  receivedAt: number | null;
  /** Recent frames with arrival times (oldest first), for the render-delayed timeline. */
  frames: TimedFrame[];
  end: BattleEnd | null;
  /**
   * Tame attempts seen in frames, in tick order, with the server's verdict. Frames are not
   * replayed, so attempts in skipped ticks are not here; the `end.tamed` list is authoritative.
   */
  tameAttempts: TameAttempt[];
  /**
   * The battle whose result the player dismissed. The server answers a (re)connect with the current battle's
   * snapshot, and one for a battle that just ended must not bring its screen back (#311).
   */
  closedId: number | null;
}

export const IDLE: BattleData = {
  phase: 'idle',
  start: null,
  previous: null,
  current: null,
  receivedAt: null,
  frames: [],
  end: null,
  tameAttempts: [],
  closedId: null,
};

/** `battle_started` (a world event). The same battle again (replay after resume) changes nothing. */
export function begin(data: BattleData, start: BattleStartInfo): BattleData {
  if (data.phase !== 'idle' && data.start?.battle_id === start.battle_id) return data;
  // `battle_started` is the authority (deduplicated by seq), so it reopens even an id that was closed (a reset world reuses ids).
  return {
    ...IDLE,
    phase: 'active',
    start,
    closedId: data.closedId === start.battle_id ? null : data.closedId,
  };
}

/**
 * One frame. Dropped when: no active battle, another battle's id, or `tick` not newer than the
 * current one (late/duplicate). Frames are never reordered or buffered: the server sends them
 * in tick order and missing ticks are simply skipped by interpolation.
 */
export function applyFrame(data: BattleData, frame: BattleFrame, now: number): BattleData {
  if (data.phase !== 'active' || data.start?.battle_id !== frame.battle_id) return data;
  if (data.current && frame.tick <= data.current.tick) return data;
  const attempts = tameAttemptsOf(frame);
  return {
    ...data,
    previous: data.current,
    current: frame,
    receivedAt: now,
    frames: [...data.frames, { frame, at: now }].slice(-FRAME_BUFFER_SIZE),
    tameAttempts: attempts.length ? [...data.tameAttempts, ...attempts] : data.tameAttempts,
  };
}

/**
 * Reconnect snapshot: carries the static start info, so it also begins a battle we missed.
 * Resets interpolation (`previous = null`). Ignored when older than what we have, or when that
 * battle already ended.
 */
export function applySnapshot(
  data: BattleData,
  start: BattleStartInfo,
  frame: BattleFrame,
  now: number,
): BattleData {
  if (data.end?.battle_id === start.battle_id || data.closedId === start.battle_id) return data;
  const same = data.phase === 'active' && data.start?.battle_id === start.battle_id;
  if (same && data.current && frame.tick < data.current.tick) return data;
  return {
    ...IDLE,
    phase: 'active',
    start,
    current: frame,
    receivedAt: now,
    frames: [{ frame, at: now }],
    tameAttempts: tameAttemptsOf(frame),
    closedId: data.closedId,
  };
}

/**
 * `battle_ended` (a world event). Keeps the last frame for the result screen. An end for another
 * battle than the active one (stale replay) is ignored; a repeat of the same end is a no-op.
 */
export function finish(data: BattleData, end: BattleEnd): BattleData {
  if (data.phase === 'active' && data.start && data.start.battle_id !== end.battle_id) return data;
  if (data.phase === 'ended' && data.end?.battle_id === end.battle_id) return data;
  if (data.phase === 'ended' && data.start?.battle_id !== end.battle_id) return data;
  return { ...data, phase: 'ended', end };
}

/**
 * A compact `battle_delta`, rebuilt into the full frame it stands for and then handled like any
 * frame. Without a baseline (no frame yet) it is dropped: the server sends a `battle_snapshot` first on
 * (re)connect, which is what the deltas build on. A skipped tick is not repaired here; the units it
 * changed show their old values until they change again or the next snapshot.
 */
export function applyDeltaMessage(data: BattleData, delta: BattleDelta, now: number): BattleData {
  if (data.phase !== 'active' || !data.start || data.start.battle_id !== delta.battle_id)
    return data;
  if (!data.current || delta.tick <= data.current.tick) return data;
  return applyFrame(data, applyDelta(data.start, data.current, delta), now);
}

export function applyMessage(data: BattleData, message: BattleMessage, now: number): BattleData {
  switch (message.kind) {
    case 'battle_frame':
      return applyFrame(data, message, now);
    case 'battle_delta':
      return applyDeltaMessage(data, message, now);
    case 'battle_snapshot':
      return applySnapshot(data, message.start, message.frame, now);
  }
}
