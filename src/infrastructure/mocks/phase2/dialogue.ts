import type { ClassOffer, DialogueChoice, NpcHere } from '@/domain/dialogue';
import type { MockResponse } from '../idempotency';
import { accept, confirm, reject, type Ctx, type WorldState } from '../worldState';
import { atShop } from './shopActions';

/** An open conversation (server side): the NPC and the node the last line came from. */
export interface MockDialogue {
  id: string;
  npcId: string;
  node: string;
}

/** The mock's instructor stands at the gate, where the shop and the tavern are. */
export const INSTRUCTOR: NpcHere = {
  npc_id: 'npc_instructor',
  name: '교관 한',
  role: 'instructor',
  can_talk: true,
};

const BYE: DialogueChoice = { choice_id: 'bye', label: '다음에 올게요' };

/** Where the player stands near an NPC; the mock's NPC list is the gate's. */
export const npcsHere = (ctx: Ctx): NpcHere[] => (atShop(ctx) ? [structuredClone(INSTRUCTOR)] : []);

/** Choices of a node: the server builds them, the client only draws them. */
function choicesOf(node: string): DialogueChoice[] {
  switch (node) {
    case 'root':
      return [{ choice_id: 'ask_class', label: '직업에 대해 물어볼래요' }, BYE];
    case 'has_offer':
      return [{ choice_id: 'thanks', label: '알겠어요' }];
    default:
      return [];
  }
}

/** Sends one line of the open dialogue as a confirmed event. */
function say(state: WorldState, d: MockDialogue, node: string, text: string, ends = false): void {
  d.node = node;
  confirm(
    state,
    {
      kind: 'dialogue_line',
      payload: {
        dialogue_id: d.id,
        npc_id: d.npcId,
        line: { text, source: 'template' },
        choices: choicesOf(node),
        ...(ends ? { ends: true } : {}),
      },
    },
    text,
  );
}

function close(state: WorldState, d: MockDialogue, outcome?: string): void {
  state.p2.dialogue = null;
  confirm(
    state,
    { kind: 'dialogue_ended', payload: { dialogue_id: d.id, ...(outcome ? { outcome } : {}) } },
    '',
  );
}

export function talkNpc(ctx: Ctx, npcId: string | undefined): MockResponse {
  const { state } = ctx;
  if (state.p2.dialogue) return reject(state, 'INVALID_ACTION', '이미 대화 중이다.');
  const npc = npcsHere(ctx).find((n) => n.npc_id === npcId);
  if (!npc) return reject(state, 'TARGET_NOT_FOUND', '여기에는 그런 사람이 없다.');
  if (!npc.can_talk) return reject(state, 'INVALID_ACTION', '지금은 말을 걸 수 없다.');
  state.p2.dialogueSeq += 1;
  const d: MockDialogue = { id: `dlg_${state.p2.dialogueSeq}`, npcId: npc.npc_id, node: 'root' };
  state.p2.dialogue = d;
  say(state, d, 'root', '어서 오게. 길을 찾는 모험가인가?');
  return accept(state, null, 0);
}

export function dialogueChoose(
  { state }: Ctx,
  dialogueId: string | undefined,
  choiceId: string | undefined,
): MockResponse {
  const d = state.p2.dialogue;
  if (!d || d.id !== dialogueId) return reject(state, 'TARGET_NOT_FOUND', '그런 대화는 없다.');
  if (!choicesOf(d.node).some((c) => c.choice_id === choiceId)) {
    return reject(state, 'INVALID_ACTION', '그 대답은 지금 고를 수 없다.');
  }
  if (choiceId === 'bye' || choiceId === 'thanks') {
    close(state, d);
  } else if (state.p2.offers.length > 0) {
    say(state, d, 'has_offer', '이미 자네 앞에 열린 길이 있네. 직업 시트에서 확인해 보게.');
  } else {
    const option = state.character.class_options?.[0];
    if (option) {
      offerClass(state, option.job, 'npc', '전직이 가능합니다.', d.npcId);
      say(state, d, 'has_offer', '자네라면 이 길에 설 수 있겠군. 직업 시트에서 확인해 보게.');
    } else {
      say(state, d, 'not_yet', '아직은 때가 아닌 듯하네. 더 걸어 보게.', true);
    }
  }
  return accept(state, null, 0);
}

export function dialogueEnd({ state }: Ctx, dialogueId: string | undefined): MockResponse {
  const d = state.p2.dialogue;
  if (!d || d.id !== dialogueId) return reject(state, 'TARGET_NOT_FOUND', '그런 대화는 없다.');
  close(state, d);
  return accept(state, null, 0);
}

/** `talk_npc` on offer while somebody can be talked to; the two answers only inside a talk. */
export function dialogueActions(ctx: Ctx): ('talk_npc' | 'dialogue_choose' | 'dialogue_end')[] {
  const { state } = ctx;
  if (state.p2.dialogue) {
    return choicesOf(state.p2.dialogue.node).length > 0
      ? ['dialogue_choose', 'dialogue_end']
      : ['dialogue_end'];
  }
  return npcsHere(ctx).some((n) => n.can_talk) ? ['talk_npc'] : [];
}

/** The server opens a class offer (an NPC, a realization or an event); it has no time limit. */
export function offerClass(
  state: WorldState,
  classId: string,
  source: ClassOffer['source'],
  text: string,
  fromNpcId?: string,
): ClassOffer {
  state.p2.offerSeq += 1;
  const offer: ClassOffer = {
    offer_id: `offer_${state.p2.offerSeq}`,
    class_id: classId,
    source,
    ...(fromNpcId ? { from_npc_id: fromNpcId } : {}),
  };
  state.p2.offers.push(offer);
  confirm(
    state,
    {
      kind: 'class_offer_available',
      payload: {
        offer_id: offer.offer_id,
        class_id: classId,
        source,
        text,
        source_kind: 'template',
      },
    },
    text,
  );
  return offer;
}

/** The requirement broke (the character took another path): the server takes the offer back. */
export function withdrawOffer(state: WorldState, offerId: string): boolean {
  const i = state.p2.offers.findIndex((o) => o.offer_id === offerId);
  if (i < 0) return false;
  state.p2.offers.splice(i, 1);
  confirm(state, { kind: 'class_offer_withdrawn', payload: { offer_id: offerId } }, '');
  return true;
}
