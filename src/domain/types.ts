/** Domain types shared by net/state/ui. No framework imports allowed here. */

/** Monotonic sequence number of a server-confirmed event. */
export type EventSeq = number;

export interface WorldEvent {
  seq: EventSeq;
  kind: string;
  payload: unknown;
}

export interface WorldSnapshot {
  /** Last event sequence included in this snapshot. */
  seq: EventSeq;
  state: unknown;
}

export type ConnectionStatus = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed';
