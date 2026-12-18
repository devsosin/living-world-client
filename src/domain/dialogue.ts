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
  /** How this NPC treats the character, a coarse band id only (design/35 D-155 B); absent = the NPC keeps no affinity. */
  bond?: AffinityBand;
}

/** Coarse affinity bands (server `AffinityBand`). The value behind them is never sent. */
export type AffinityBand = 'stranger' | 'acquaintance' | 'trusted' | 'disciple';

const BAND_PHRASES: Record<AffinityBand, string> = {
  stranger: '낯선 사이',
  acquaintance: '안면이 있는 사이',
  trusted: '신뢰하는 사이',
  disciple: '제자로 대하는 사이',
};

/** Coarse phrase of a band; an id this client does not know shows nothing. */
export const bandPhrase = (band: string | undefined): string | undefined =>
  band !== undefined && Object.hasOwn(BAND_PHRASES, band)
    ? BAND_PHRASES[band as AffinityBand]
    : undefined;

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
  /** Server-made choices, each tied to an allowed action. Empty when `ends`. */
  choices: DialogueChoice[];
  /** Last line: the server follows it with `dialogue_ended` (`completed`). */
  ends?: boolean;
  /** The NPC's tone band for this line (only NPCs that keep affinity); a hint, not a fact. */
  tone?: AffinityBand;
}

/** `completed`: the tree ran out · `left`: `dialogue_end` · `interrupted`: the server closed it (left the place, another talk). */
export type DialogueOutcome =
  'completed' | 'left' | 'interrupted' | (string & Record<never, never>);

/**
 * `snapshot.dialogue` (server SRV-173 fixture `snapshot_dialogue.json`): the conversation that is open right now,
 * same shape as `dialogue_line` minus `ends`. Null/absent = none. `activeDialogue` uses it to restore the sheet when the event log holds no line of the talk.
 */
export type OpenDialogue = Omit<DialogueLine, 'ends'>;

/** Payload of the `dialogue_ended` event; a missing `outcome` means an unknown reason. */
export interface DialogueEnded {
  dialogue_id: string;
  outcome?: DialogueOutcome;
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

/** What a class offer says about where it came from (the server's `source`; unknown = plain "제안"). */
export function offerSourceLabel(source: ClassOfferSource): string {
  switch (source) {
    case 'npc':
      return '직업 NPC의 제안';
    case 'realization':
      return '스스로 깨달음';
    case 'event':
      return '사건으로 열림';
    default:
      return '제안';
  }
}

/** One row of the class sheet: a class that can be taken (`class_options`) and/or is on offer. */
export interface ClassCandidate {
  job: string;
  /** Present when the server has an open offer for this class. */
  offer?: ClassOffer;
}

/**
 * Classes to list on the job sheet: the server's `class_options` plus every open offer, one row
 * per class (the offer wins, it carries the source). Order: options first, then offers only.
 */
export function classCandidates(
  options: readonly { job: string }[] | undefined,
  offers: readonly ClassOffer[],
): ClassCandidate[] {
  const rows = new Map<string, ClassCandidate>();
  for (const o of options ?? []) rows.set(o.job, { job: o.job });
  for (const offer of offers) rows.set(offer.class_id, { job: offer.class_id, offer });
  return [...rows.values()];
}
