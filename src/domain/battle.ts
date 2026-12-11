/**
 * Battle frames share the WebSocket with world events but carry no `seq`/`state_version`
 * (docs 15-data-and-contracts, server PR #24). Only the routing envelope is typed here;
 * battle state is built in client#8.
 */
export interface BattleMessage {
  kind: 'battle_frame' | 'battle_snapshot';
  /** `battle_frame` has `battle_id` at top level; `battle_snapshot` nests it in `frame`. */
  [field: string]: unknown;
}
