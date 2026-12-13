import approach from './fixtures/action_approach_nearby.json';
import targetNotFound from './fixtures/action_rejected_target_not_found.json';
import noticed from './fixtures/event_encounter_started_noticed.json';
import landmarkPassed from './fixtures/event_narration_landmark_passed.json';
import progress from './fixtures/event_narration_progress.json';
import signAhead from './fixtures/event_narration_sign_ahead.json';
import terrainChange from './fixtures/event_narration_terrain_change.json';
import timeOfDay from './fixtures/event_narration_time_of_day.json';
import travellerMeeting from './fixtures/event_narration_traveller_meeting.json';
import updated from './fixtures/event_nearby_updated.json';
import page from './fixtures/events_page_with_narration.json';
import view from './fixtures/nearby_view.json';

/**
 * Copies of the server's nearby fixtures (`server/crates/protocol/fixtures/nearby/`, server PR
 * #83). Re-copy them when the contract changes; the contract test checks them against the types.
 */
export const nearbyFixtures = {
  view,
  updated,
  noticed,
  page,
  narration: { landmarkPassed, progress, signAhead, terrainChange, timeOfDay, travellerMeeting },
  approach,
  targetNotFound,
};
