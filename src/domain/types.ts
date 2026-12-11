/** Primitive domain types shared by all layers. No framework imports allowed here. */

/** Monotonic sequence number of a server-confirmed event. */
export type EventSeq = number;

/** World version; bumped by every confirmed state change. Sent back as `expected_state_version`. */
export type StateVersion = number;

export type ConnectionStatus = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed';
