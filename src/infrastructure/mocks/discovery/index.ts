import type { SpecialAction } from '@/domain/specialActions';
import type { ActionId } from '@/domain/actions';
import type { MockResponse } from '../idempotency';
import { accept, confirm, reject, type Ctx, type WorldState } from '../worldState';
import eventHint from './fixtures/event_exploration_hint.json';
import eventOffered from './fixtures/event_special_action_offered.json';
import hintStep1 from './fixtures/exploration_hint_step1.json';
import hintStep2 from './fixtures/exploration_hint_step2.json';
import nearbyEngageable from './fixtures/nearby_engageable.json';
import entranceArrived from './fixtures/special_actions_entrance_arrived.json';
import hidden from './fixtures/special_actions_hidden.json';
import trailReached from './fixtures/special_actions_trail_reached.json';

/**
 * Copies of the server's auto-discovery fixtures (`server/crates/protocol/fixtures/discovery/`, server
 * PR #267). Re-copy them when the contract changes; `discoveryContract.test.ts` fails on drift.
 */
export const discoveryFixtures = {
  eventHint,
  eventOffered,
  hintStep1,
  hintStep2,
  nearbyEngageable,
  entranceArrived,
  hidden,
  trailReached,
} as const;

/** Special actions still valid now (`expires_at_seconds` is a game second). */
export function activeSpecials(s: WorldState): SpecialAction[] {
  const now = s.clock();
  return s.specials.filter((a) => a.expires_at_seconds === undefined || a.expires_at_seconds > now);
}

/** `action_id`s of the special actions: the server also lists them in `available_actions`. */
export function specialActionIds(s: WorldState): ActionId[] {
  return activeSpecials(s).map((a) => a.action_id);
}

/**
 * Dev/test shortcut: the server marks a new special action. Like the server's `special_action_offered`
 * it takes a `seq` but does not bump `state_version`.
 */
export function offerSpecial(s: WorldState, action: SpecialAction): void {
  if (s.specials.some((a) => a.id === action.id)) return;
  s.specials.push(structuredClone(action));
  s.seq += 1;
  s.events.push({
    seq: s.seq,
    state_version: s.version,
    text: `무언가 눈에 띈다: ${action.label}`,
    kind: 'special_action_offered',
    payload: { action: structuredClone(action) },
  });
}

/**
 * `investigate_sign` on a special action: the item is consumed and one clue is confirmed. The real
 * trail chain (3 clues → entrance) is the server's; the mock only closes the item.
 */
export function investigate(ctx: Ctx, targetId: string | undefined): MockResponse {
  const s = ctx.state;
  const item = activeSpecials(s).find(
    (a) => a.action_id === 'investigate_sign' && a.target_id === targetId,
  );
  if (!item) return reject(s, 'INVALID_ACTION', '지금 조사할 흔적이 없다.');
  s.specials = s.specials.filter((a) => a.id !== item.id);
  confirm(
    s,
    {
      kind: 'trail_progressed',
      payload: { trail_id: item.target_id ?? 'trail', clues: 1, needed: 3 },
    },
    '단서를 하나 모았다.',
  );
  return accept(s, null, 0);
}
