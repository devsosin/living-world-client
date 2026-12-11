import type { RealtimeHandlers, RealtimePort } from '@/application/ports';
import type { EventSeq } from '@/domain/types';

/**
 * WebSocket subscription to server-confirmed state. STUB: no connection logic yet.
 *
 * Planned protocol: on (re)connect send the last applied event seq; the server
 * replays missed events, or answers with a fresh snapshot if the gap is too large.
 * Plain TS on purpose (no React) so a UI framework swap does not touch it.
 */
export class GameSocket implements RealtimePort {
  private lastSeq: EventSeq | null = null;

  constructor(
    private readonly url: string,
    private readonly handlers: RealtimeHandlers,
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
