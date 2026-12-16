import endedTamed from './fixtures/battle_ended_tamed_event.json';
import ended from './fixtures/battle_ended_event.json';
import frame from './fixtures/battle_frame.json';
import delta from './fixtures/battle_delta.json';
import snapshot from './fixtures/battle_snapshot.json';
import started from './fixtures/battle_started_event.json';
import moveUnit from './fixtures/input_move_unit.json';
import setAuto from './fixtures/input_set_auto.json';
import tame from './fixtures/input_tame.json';
import useSkill from './fixtures/input_use_skill.json';
import accepted from './fixtures/response_accepted.json';
import rejected from './fixtures/response_rejected.json';

/**
 * Copies of the server's protocol fixtures (`server/crates/protocol/fixtures/battle/`, server
 * PR #24/#25). Re-copy them when the contract changes; the contract test fails if they drift
 * from the TypeScript types.
 */
export const battleFixtures = {
  started,
  frame,
  delta,
  snapshot,
  ended,
  endedTamed,
  inputs: { moveUnit, useSkill, tame, setAuto },
  responses: { accepted, rejected },
};

/** Fixture replay order as the socket would deliver it: start, a frame, then the end. */
export const fixtureWireMessages = (): string[] =>
  [started, frame, ended].map((m) => JSON.stringify(m));
