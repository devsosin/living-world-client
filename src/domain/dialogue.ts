import type { ActionId } from './actions';
import type { WorldSnapshot } from './snapshot';

/**
 * NPC dialogue and class offers (design/15 "NPC 대화", D-106 D: choices only, no free text; D-113).
 * Every field is optional on the wire: a server without them means "nobody to talk to, no offers".
 */

/** `snapshot.npcs_here[]`: an NPC standing where the character is. */
export interface NpcHere {
  npc_id: string;
  name: string;
  role: string;
  can_talk: boolean;
}

/** `source`: the server template or the AI (PHASE 3); the client shows both the same way. */
export type LineSource = 'template' | 'ai' | (string & Record<never, never>);

export interface DialogueChoice {
  choice_id: string;
  label: string;
}

/** Payload of the `dialogue_line` event. */
export interface DialogueLine {
  dialogue_id: string;
  npc_id: string;
  line: { text: string; source: LineSource };
  /** Server-made choices, each tied to an allowed action. Empty with `ends` = nothing left to pick. */
  choices: DialogueChoice[];
  /** The conversation is over after this line (only `dialogue_end`/closing is left). */
  ends?: boolean;
}

/** Payload of the `dialogue_ended` event. */
export interface DialogueEnded {
  dialogue_id: string;
  /** Short server note on the result (e.g. a class was chosen); unknown values are ignored. */
  outcome?: string;
}

/** Where a class offer came from (unknown values possible). */
export type ClassOfferSource = 'npc' | 'realization' | 'event' | (string & Record<never, never>);

/** `snapshot.class_offers[]`: no expiry; the server removes it when the requirement breaks. */
export interface ClassOffer {
  offer_id: string;
  class_id: string;
  source: ClassOfferSource;
  from_npc_id?: string;
}

/** Payload of `class_offer_available`: `text` is the server's wording (e.g. "전직이 가능합니다"). */
export interface ClassOfferAvailable {
  offer_id: string;
  class_id: string;
  source: ClassOfferSource;
  text: string;
  source_kind: LineSource;
}

export interface ClassOfferWithdrawn {
  offer_id: string;
}

export const DIALOGUE_ACTIONS: readonly ActionId[] = [
  'talk_npc',
  'dialogue_choose',
  'dialogue_end',
];

/** NPCs the player can start a talk with right now (the server also has to offer `talk_npc`). */
export function talkableNpcs(
  snapshot: Pick<WorldSnapshot, 'npcs_here' | 'available_actions'>,
): NpcHere[] {
  if (!snapshot.available_actions.includes('talk_npc')) return [];
  return (snapshot.npcs_here ?? []).filter((n) => n.can_talk);
}

/** The offers on screen: absent field = none. Order is the server's. */
export function classOffers(snapshot: Pick<WorldSnapshot, 'class_offers'>): ClassOffer[] {
  return snapshot.class_offers ?? [];
}
