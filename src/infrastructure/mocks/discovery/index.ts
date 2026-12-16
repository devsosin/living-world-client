import type { ExplorationHint, SpecialAction } from '@/domain/specialActions';
import type { ActionId } from '@/domain/actions';
import type { MockResponse } from '../idempotency';
import type { EventBody } from '@/domain/events';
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

/** Where the mock's automatic discovery stands (stage 0–4, see `advanceDiscovery`). */
export interface DiscoveryState {
  stage: number;
  hint?: ExplorationHint;
  /** The revealed trace is in `nearby` as a `sign` entry. */
  signRevealed: boolean;
  clues: number;
}

export const newDiscovery = (): DiscoveryState => ({ stage: 0, signRevealed: false, clues: 0 });

/** Server-style sign entry of the revealed trace (no coordinates; coarse bearing and distance). */
export const MOCK_SIGN_ENTRY = {
  id: 'rm_9',
  kind: 'sign',
  tier: 'sign',
  label: '발자국',
  attitude: 'unknown',
  bearing: 'ne',
  distance_km: 3,
} as const;

function push(s: WorldState, text: string, body: EventBody, bumpVersion = false): void {
  if (bumpVersion) return confirm(s, body, text);
  s.seq += 1;
  s.events.push({ seq: s.seq, state_version: s.version, text, ...body });
}

/**
 * Dev/test shortcut: one step of the automatic discovery the server does over time (no player action).
 * 1 vague feeling → 2 bearing → 3 the trace appears (a `discovered` log line, a new `sign` in `nearby`)
 * → 4 the character reaches it and the server offers `investigate_sign`. Returns false when finished.
 */
export function advanceDiscovery(s: WorldState): boolean {
  const d = s.discovery;
  if (d.stage >= 4) return false;
  d.stage += 1;
  if (d.stage === 1) {
    d.hint = { step: 1 };
    push(s, '이 근처에 누군가 다닌 흔적이 있는 듯하다.', {
      kind: 'exploration_hint',
      payload: { step: 1, text: '이 근처에 누군가 다닌 흔적이 있는 듯하다.' },
    });
  } else if (d.stage === 2) {
    d.hint = { step: 2, bearing: 'ne' };
    const { text } = discoveryFixtures.eventHint;
    push(s, text, { kind: 'exploration_hint', payload: { step: 2, bearing: 'ne', text } });
  } else if (d.stage === 3) {
    delete d.hint;
    d.signRevealed = true;
    push(s, '북동쪽에서 발자국이 눈에 띈다.', {
      kind: 'narration',
      payload: {
        trigger: 'sign_ahead',
        text: '북동쪽에서 발자국이 눈에 띈다.',
        variant: 'discovered',
      },
    });
  } else {
    offerSpecial(s, discoveryFixtures.trailReached[0] as SpecialAction);
  }
  return true;
}

/**
 * `investigate_sign` on a special action: one clue per investigation. After the third the dungeon entrance is
 * discovered and the server offers `enter_dungeon`. (The real chain and its timing are the server's.)
 */
export function investigate(ctx: Ctx, targetId: string | undefined): MockResponse {
  const s = ctx.state;
  const item = activeSpecials(s).find(
    (a) => a.action_id === 'investigate_sign' && a.target_id === targetId,
  );
  if (!item) return reject(s, 'INVALID_ACTION', '지금 조사할 흔적이 없다.');
  s.specials = s.specials.filter((a) => a.id !== item.id);
  s.discovery.clues += 1;
  const clues = s.discovery.clues;
  push(
    s,
    '단서를 하나 모았다.',
    {
      kind: 'trail_progressed',
      payload: { trail_id: item.target_id ?? 'trail', clues, needed: 3 },
    },
    true,
  );
  if (clues < 3) {
    offerSpecial(s, item);
  } else {
    s.discovery.signRevealed = false;
    push(
      s,
      '폐광을 찾았다.',
      {
        kind: 'place_discovered',
        payload: {
          place: { id: 'abandoned_mine', name: '폐광', kind: 'dungeon', point: { x: 31.5, y: 62 } },
        },
      },
      true,
    );
    offerSpecial(s, discoveryFixtures.entranceArrived[0] as SpecialAction);
  }
  return accept(s, null, 0);
}
