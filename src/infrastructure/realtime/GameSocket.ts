import type { RealtimeHandlers, RealtimePort } from '@/application/ports';
import type { WorldEvent } from '@/domain/events';
import type { WorldSnapshot } from '@/domain/snapshot';
import type { EventSeq } from '@/domain/types';
import { backoffDelay } from './backoff';
import { decodeServerMessage } from './decode';
import { SESSION_REPLACED_CLOSE_CODE, resumeMessage, sessionSubprotocol } from './protocol';
import { SeqTracker, type SeqBaseline } from './SeqTracker';

/** The slice of the browser `WebSocket` this adapter uses (a fake implements it in tests). */
export interface SocketLike {
  onopen: (() => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: ((e?: { code?: number }) => void) | null;
  onerror: (() => void) | null;
  send(data: string): void;
  close(): void;
}

export interface GameSocketOptions {
  url: string;
  handlers: RealtimeHandlers;
  /** HTTPS snapshot fetch used when events were missed (a gap in `seq`). */
  fetchSnapshot: () => Promise<WorldSnapshot>;
  createSocket?: (url: string) => SocketLike;
  /** Read on every (re)connect: the session token for the `bearer.<token>` subprotocol; null = no account (pre-account contract). */
  getToken?: () => string | null;
}

/**
 * WebSocket subscription to server-confirmed events. Plain TS (no React).
 *
 * - On every (re)open with a known seq it sends `{"type":"resume","resume_from":<seq>}`;
 *   the server replays missed events or answers with a `snapshot` message.
 * - Events are applied strictly in `seq` order; duplicates are dropped; a gap triggers a
 *   snapshot refetch (events arriving meanwhile are held, then replayed if newer).
 * - Battle frames have no seq and go to `handlers.onBattle` untouched.
 * - `session_replaced` frame or close code 4001 → status `replaced`, no auto-reconnect; `connect()`
 *   again (the user's choice) resumes from the last seq and replaces the other connection.
 * - Unexpected close → `reconnecting` with exponential backoff (500 ms … 30 s).
 */
export class GameSocket implements RealtimePort {
  private readonly seq = new SeqTracker();
  private readonly createSocket: (url: string) => SocketLike;
  private socket: SocketLike | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private attempt = 0;
  private stopped = true;
  private resyncing = false;
  private held: WorldEvent[] = [];
  /** Bumped on every open/close so late async results of an old connection are ignored. */
  private generation = 0;

  constructor(private readonly options: GameSocketOptions) {
    this.createSocket =
      options.createSocket ??
      ((url) => {
        const token = options.getToken?.() ?? null;
        const socket = token ? new WebSocket(url, [sessionSubprotocol(token)]) : new WebSocket(url);
        return socket as unknown as SocketLike;
      });
  }

  private get handlers(): RealtimeHandlers {
    return this.options.handlers;
  }

  get resumeFrom(): EventSeq | null {
    return this.seq.lastSeq;
  }

  seed(baseline: SeqBaseline): void {
    this.seq.seed(baseline);
  }

  connect(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.attempt = 0;
    this.open('connecting');
  }

  close(): void {
    this.shutdown();
    this.handlers.onStatus('closed');
  }

  private shutdown(): void {
    this.stopped = true;
    this.generation++;
    this.abandonResync();
    this.clearTimer();
    const s = this.socket;
    this.socket = null;
    if (s) {
      s.onopen = s.onmessage = s.onclose = s.onerror = null;
      s.close();
    }
  }

  private open(status: 'connecting' | 'reconnecting'): void {
    this.handlers.onStatus(status);
    const s = this.createSocket(this.options.url);
    const gen = ++this.generation;
    this.socket = s;
    s.onopen = () => {
      if (gen !== this.generation) return;
      this.attempt = 0;
      this.handlers.onStatus('open');
      const last = this.seq.lastSeq;
      if (last !== null) s.send(resumeMessage(last));
    };
    s.onmessage = (e) => {
      if (gen === this.generation) this.receive(e.data);
    };
    s.onclose = (e) => {
      if (gen !== this.generation) return;
      if (e?.code === SESSION_REPLACED_CLOSE_CODE) this.replaced();
      else this.scheduleReconnect();
    };
    s.onerror = () => {
      // `close` follows an error; reconnect is handled there.
    };
  }

  /** Stops like `close()` (no retry) but reports `replaced`; `connect()` starts over. */
  private replaced(): void {
    this.shutdown();
    this.handlers.onStatus('replaced');
  }

  private scheduleReconnect(): void {
    this.generation++;
    this.abandonResync();
    this.socket = null;
    if (this.stopped) return;
    this.handlers.onStatus('reconnecting');
    const delay = backoffDelay(this.attempt++);
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this.stopped) this.open('reconnecting');
    }, delay);
  }

  private abandonResync(): void {
    this.resyncing = false;
    this.held = [];
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private receive(raw: unknown): void {
    const msg = decodeServerMessage(raw);
    switch (msg.type) {
      case 'battle':
        this.handlers.onBattle?.(msg.message);
        break;
      case 'nearby':
        // Outside the seq line on purpose: no gap check, no hold during a resync, no lastSeq change.
        this.handlers.onNearby?.(msg.nearby);
        break;
      case 'chat':
        // Like nearby: outside the seq line, never held, never moves the resume point.
        this.handlers.onChat?.(msg.message);
        break;
      case 'snapshot':
        this.applySnapshot(msg.snapshot);
        break;
      case 'event':
        this.receiveEvent(msg.event);
        break;
      case 'replaced':
        this.replaced();
        break;
      case 'ignored':
        break;
    }
  }

  private receiveEvent(event: WorldEvent): void {
    if (this.resyncing) {
      this.held.push(event);
      return;
    }
    const verdict = this.seq.judge(event);
    if (verdict === 'duplicate') return;
    if (verdict === 'gap') {
      this.held.push(event);
      void this.resync();
      return;
    }
    this.seq.advanceTo(event.seq, event.state_version);
    this.handlers.onEvent(event);
  }

  private applySnapshot(snapshot: WorldSnapshot): void {
    this.seq.resetTo(snapshot.seq, snapshot.state_version);
    this.handlers.onSnapshot(snapshot);
    this.flushHeld();
  }

  /** Replays held events that follow the new baseline; a remaining gap resyncs again. */
  private flushHeld(): void {
    const pending = this.held.sort((a, b) => a.seq - b.seq);
    this.held = [];
    this.resyncing = false;
    for (const e of pending) this.receiveEvent(e);
  }

  private async resync(): Promise<void> {
    this.resyncing = true;
    const gen = this.generation;
    try {
      const snapshot = await this.options.fetchSnapshot();
      if (gen !== this.generation) return;
      this.applySnapshot(snapshot);
    } catch {
      if (gen !== this.generation) return;
      // Fetch failed: drop to reconnect, whose resume_from asks the server again.
      this.abandonResync();
      this.socket?.close();
    }
  }
}
