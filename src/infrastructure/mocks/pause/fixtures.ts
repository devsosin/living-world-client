import continueOff from './fixtures/action_move_continue_off.json';
import resume from './fixtures/action_resume_move.json';
import paused from './fixtures/event_move_paused_low_hp.json';
import startedResumed from './fixtures/event_move_started_resumed.json';
import snapshotPaused from './fixtures/snapshot_paused_move.json';

/**
 * Copies of the server's move-continuation fixtures (`server/crates/protocol/fixtures/pause/`, server
 * PR #114). Re-copy them when the contract changes; the contract test fails if they drift.
 */
export const pauseFixtures = {
  actions: { continueOff, resume },
  snapshotPaused,
  events: { paused, startedResumed },
};
