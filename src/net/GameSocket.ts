import type { ConnectionStatus, EventSeq, WorldEvent, WorldSnapshot } from '@/domain/types';

export interface GameSocketHandlers {
  onEvent(event: WorldEvent): void;
  onSnapshot(snapshot: WorldSnapshot): void;
  onStatus(status: ConnectionStatus): void;
}

/**
 * WebSocket subscription to server-confirmed state. STUB: no connection logic yet.
 *
 * Planned protocol: on (re)connect send the last applied event seq; the server
 * replays missed events, or answers with a fresh snapshot if the gap is too large.
 * Plain TS on purpose (no React) so a UI framework swap does not touch it.
 */
export class GameSocket {
  private lastSeq: EventSeq | null = null;

  constructor(
    private readonly url: string,
    private readonly handlers: GameSocketHandlers,
  ) {}

  connect(): void {
    void this.url;
    this.handlers.onStatus('idle'); // TODO: open WebSocket, resume from lastSeq
  }

  close(): void {
    this.handlers.onStatus('closed');
  }

  get resumeFrom(): EventSeq | null {
    return this.lastSeq;
  }
}
