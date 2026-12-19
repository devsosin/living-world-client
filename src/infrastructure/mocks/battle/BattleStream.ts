import type { RealtimeHandlers } from '@/application/ports';
import type { WorldEvent } from '@/domain/events';
import { MockBattle, type BattleSim } from './MockBattle';

export interface BattleStreamOptions {
  /** Where messages go; in tests/dev this is what the socket would hand to `RealtimeHandlers`. */
  handlers: Pick<RealtimeHandlers, 'onEvent' | 'onBattle'>;
  battle?: BattleSim;
  /** Starting world `seq`/`state_version` for the start/end events (frames carry neither). */
  baseline?: { seq: number; state_version: number };
}

/**
 * Plays a `MockBattle` as the server would: `battle_started` event, one `battle_frame` per
 * tick on a fixed interval (fake timers drive it in tests), then `battle_ended`. Only the two
 * events consume `seq`/`state_version`.
 */
export class BattleStream {
  readonly battle: BattleSim;
  private seq: number;
  private version: number;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly options: BattleStreamOptions) {
    this.battle = options.battle ?? new MockBattle();
    this.seq = options.baseline?.seq ?? 0;
    this.version = options.baseline?.state_version ?? 0;
  }

  get running(): boolean {
    return this.timer !== null;
  }

  start(): void {
    if (this.timer || this.battle.ended) return;
    this.emit({ kind: 'battle_started', payload: this.battle.start }, '전투가 시작되었다.');
    this.timer = setInterval(() => this.tick(), this.battle.start.tick_ms);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Reconnect: the current frame with the start info, as a `battle_snapshot`. */
  sendSnapshot(): void {
    this.options.handlers.onBattle?.({
      kind: 'battle_snapshot',
      start: this.battle.start,
      frame: this.battle.frame(),
    });
  }

  /** One tick by hand (what the interval does). */
  tick(): void {
    const { frame, end } = this.battle.step();
    this.options.handlers.onBattle?.({ kind: 'battle_frame', ...frame });
    if (end) {
      this.stop();
      this.emit({ kind: 'battle_ended', payload: end }, '전투가 끝났다.');
    }
  }

  private emit(body: Pick<WorldEvent, 'kind' | 'payload'>, text: string): void {
    this.seq += 1;
    this.version += 1;
    this.options.handlers.onEvent({
      seq: this.seq,
      state_version: this.version,
      text,
      ...body,
    } as WorldEvent);
  }
}
