import type { ConnectionStatus, EventSeq, WorldEvent, WorldSnapshot } from '@/domain/types';

/**
 * Ports: what use cases need from the outside world. Implemented in
 * `infrastructure/`; application code depends on these interfaces only.
 */

/** Sends intents to the server (HTTPS). The server decides; the result is never applied locally. */
export interface ApiPort {
  request<T>(path: string, init?: RequestInit): Promise<T>;
}

export interface RealtimeHandlers {
  onEvent(event: WorldEvent): void;
  onSnapshot(snapshot: WorldSnapshot): void;
  onStatus(status: ConnectionStatus): void;
}

/** Subscription to server-confirmed events with resume-from-seq / snapshot resync. */
export interface RealtimePort {
  connect(): void;
  close(): void;
  readonly resumeFrom: EventSeq | null;
}

export type RealtimeFactory = (handlers: RealtimeHandlers) => RealtimePort;
