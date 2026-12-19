import { CrowdTimeline } from './crowd';
import type { EntityId } from '../types';
import { RENDER_DELAY_TICKS } from './timeline';
import type { BattleDelta, BattleId, BattleResult, BattleStartInfo, BattlePlace } from './types';

/**
 * Battle replay (design/31, server `protocol::battle::replay`). The server's record is
 * `{start, keyframes, deltas}`: `deltas` hold one compact `battle_delta` per tick from tick 1,
 * `keyframes` hold every unit's state at tick 0 and every `REPLAY_KEYFRAME_INTERVAL` ticks (same
 * shape, no events). Nothing here talks to the server; the player only plays what was stored.
 */

/** The only record format this client can play; anything else is "no longer playable". */
export const SUPPORTED_REPLAY_FORMAT = 1;

/** One row of `GET /api/characters/{id}/battles`. */
export interface BattleRecord {
  battle_id: BattleId;
  ended_at_ms: number;
  result: BattleResult;
  summary: string;
  units: number;
  ticks: number;
  highlight: boolean;
  size_bytes: number;
  rule_version: number;
  format_version: number;
  /** The record was made under another rule version: it plays as it happened, but today's rules may give another result. */
  rule_outdated: boolean;
  place?: BattlePlace;
  /** A joint battle (omitted for a single-player one). */
  joint?: boolean;
  /** Character ids of every member, the record's owner first; omitted for a single-player battle. */
  members?: EntityId[];
}

export interface BattleRecordList {
  battles: BattleRecord[];
  current_rule_version: number;
  /** `before` value for the next page; absent on the last page. */
  next_before?: BattleId;
}

export interface BattleReplay {
  start: BattleStartInfo;
  keyframes: BattleDelta[];
  deltas: BattleDelta[];
}

/** A fetched record: playable, or in a format this client does not know. */
export type ReplayResult =
  | { kind: 'ok'; replay: BattleReplay; ruleOutdated: boolean; formatVersion: number }
  | { kind: 'unsupported'; formatVersion: number };

export const REPLAY_SPEEDS = [0.5, 1, 2, 4] as const;
export type ReplaySpeed = (typeof REPLAY_SPEEDS)[number];

/** How many ticks ahead of the render position are fed to the timeline (it blends two buffered frames). */
const LOOKAHEAD_TICKS = 2;

/** The last tick of a record. */
export function replayLastTick(replay: BattleReplay): number {
  return replay.deltas.at(-1)?.tick ?? 0;
}

/**
 * Plays a record on a `CrowdTimeline` (the canvas renderer's input). The position is a fractional
 * tick; `advance(dtMs)` moves it by `dt × speed`, `seek(tick)` jumps (rebuilding from the nearest
 * keyframe), and the timeline is fed on a virtual clock (`timeMs`) so pausing, speed and seeking
 * need no change in the renderer: it just draws at `timeMs`.
 */
export class ReplayPlayer {
  readonly lastTick: number;
  private readonly tickMs: number;
  private readonly keyframes: BattleDelta[];
  private readonly deltas: BattleDelta[];
  private fedTick = 0;
  private position = 0;
  /** Timeline for the renderer; replaced on every seek, so read it again after `seek`. */
  timeline: CrowdTimeline;
  speed: ReplaySpeed = 1;
  playing = false;

  constructor(readonly replay: BattleReplay) {
    this.tickMs = replay.start.tick_ms;
    this.lastTick = replayLastTick(replay);
    this.keyframes = [...replay.keyframes].sort((a, b) => a.tick - b.tick);
    this.deltas = replay.deltas;
    this.timeline = new CrowdTimeline(replay.start);
    this.seek(0);
  }

  /** Current position in ticks (fractional). */
  get tick(): number {
    return this.position;
  }

  get ended(): boolean {
    return this.position >= this.lastTick;
  }

  /** The renderer's clock: pass this to the painter's `draw`. */
  get timeMs(): number {
    return (this.position + RENDER_DELAY_TICKS) * this.tickMs;
  }

  play() {
    if (this.ended) this.seek(0);
    this.playing = true;
  }

  pause() {
    this.playing = false;
  }

  /** Move the position by `dtMs` of real time when playing; stops at the end. */
  advance(dtMs: number) {
    if (!this.playing) return;
    const next = Math.min(this.lastTick, this.position + (dtMs * this.speed) / this.tickMs);
    this.position = next;
    this.feedTo(next);
    if (next >= this.lastTick) this.playing = false;
  }

  /** Jump to `tick` (clamped). Rebuilds from the nearest earlier keyframe, so the cost is at most one keyframe interval of deltas. */
  seek(tick: number) {
    const target = Math.min(this.lastTick, Math.max(0, tick));
    const key = this.keyframeBefore(Math.floor(target));
    this.timeline = new CrowdTimeline(this.replay.start);
    this.fedTick = key?.tick ?? 0;
    this.position = target;
    if (key) this.timeline.ingestDelta(key, key.tick * this.tickMs);
    this.feedTo(target);
    // Fill timeline.cur now, so counts read right after a seek are those of the new position.
    this.timeline.sample(this.timeMs);
  }

  private keyframeBefore(tick: number): BattleDelta | null {
    let found: BattleDelta | null = null;
    for (const k of this.keyframes) {
      if (k.tick > tick) break;
      found = k;
    }
    return found;
  }

  /** Feed deltas up to the position plus a small lookahead; `at` is the tick's own time, so the clock anchor stays at zero. */
  private feedTo(position: number) {
    const upto = Math.min(this.lastTick, Math.ceil(position) + LOOKAHEAD_TICKS);
    // Deltas start at tick 1 and are consecutive, so tick n sits at index n - 1.
    while (this.fedTick < upto) {
      const d = this.deltas[this.fedTick];
      if (!d) break;
      this.timeline.ingestDelta(d, d.tick * this.tickMs);
      this.fedTick = d.tick;
    }
  }
}
