import actionRest from './fixtures/action_rest.json';
import endedCompleted from './fixtures/event_rest_ended_completed.json';
import endedMoved from './fixtures/event_rest_ended_moved.json';
import started from './fixtures/event_rest_started.json';
import snapshotRest from './fixtures/snapshot_rest.json';

/**
 * Copies of the server's rest fixtures (`server/crates/protocol/fixtures/rest/`, server PR #113).
 * Re-copy them when the contract changes; the contract test fails if they drift from the types.
 */
export const restFixtures = {
  action: actionRest,
  snapshotRest,
  events: { started, endedCompleted, endedMoved },
};
