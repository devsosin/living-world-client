import contribute from './fixtures/action_contribute_event.json';
import runMove from './fixtures/action_move_to_point_run.json';
import notActive from './fixtures/action_rejected_event_not_active.json';
import stamina from './fixtures/character_stamina.json';
import territoryChanged from './fixtures/event_territory_changed.json';
import warEnded from './fixtures/event_war_report_ended.json';
import warOngoing from './fixtures/event_war_report_ongoing.json';
import resolved from './fixtures/event_world_event_resolved.json';
import started from './fixtures/event_world_event_started.json';
import updated from './fixtures/event_world_event_updated.json';
import worldView from './fixtures/world_view.json';

/**
 * Copies of the server's PHASE 1 world fixtures (`server/crates/protocol/fixtures/world/`, server
 * PR #82). Re-copy them when the contract changes; the contract test fails if they drift from
 * the TypeScript types or the mock world.
 */
export const worldFixtures = {
  worldView,
  stamina,
  events: { started, updated, resolved, territoryChanged, warOngoing, warEnded },
  actions: { contribute, runMove },
  responses: { notActive },
};
