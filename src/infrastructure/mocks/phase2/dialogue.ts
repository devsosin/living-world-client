import type { ClassOffer, DialogueChoice, DialogueOutcome, NpcHere } from '@/domain/dialogue';
import type { Job } from '@/domain/character';
import { jobLabel } from '@/domain/labels';
import type { MockResponse } from '../idempotency';
import { accept, confirm, reject, type Ctx, type WorldState } from '../worldState';
import { chooseClass, grantKeyItem } from './itemActions';
import { atShop } from './shopActions';

/** An open conversation (server side): the NPC and the node the last line came from. */
export interface MockDialogue {
  id: string;
  npcId: string;
  node: string;
}

interface TreeChoice {
  id: string;
  label: string;
  /** Next node; a choice without one is a leaf and ends the talk (`completed`). */
  next?: string;
}
interface TreeNode {
  id: string;
  text: string;
  /** A line the AI phrased (design/15: the server template picks the request, the AI only words it). */
  source?: 'ai';
  choices: TreeChoice[];
}
interface MockNpc extends NpcHere {
  /** Where the NPC stands; the mock's gate is `gate`. */
  location: string;
  tree: TreeNode[];
}

const BYE: TreeChoice = { id: 'bye', label: '그럼 이만.' };
const BACK: TreeChoice = { id: 'back', label: '다른 이야기를 듣는다.', next: 'start' };

/**
 * Mock NPCs in the server's shape (design/15, server SRV-167 seed): ids, names and the role
 * names (`class_instructor`, `watch`) follow the server fixtures `crates/protocol/fixtures/dialogue`.
 */
const NPCS: MockNpc[] = [
  {
    npc_id: 'class_instructor',
    name: '교관 하이델',
    role: 'class_instructor',
    can_talk: true,
    location: 'gate',
    tree: [
      {
        id: 'start',
        text: '모험가인가. 무엇이 궁금한가?',
        choices: [
          { id: 'about_classes', label: '직업이 무엇인지 알고 싶다.', next: 'classes' },
          BYE,
        ],
      },
      // `classes` gets its action-bound choices (`pick_<class>`) from the character, see `choicesOf`.
      { id: 'classes', text: '', choices: [BACK, BYE] },
      { id: 'chosen', text: '좋은 선택이다. 그 길을 끝까지 걸어 보게.', choices: [] },
    ],
  },
  {
    npc_id: 'gate_captain',
    name: '경비 대장 브란',
    role: 'watch',
    can_talk: true,
    location: 'gate',
    tree: [
      {
        id: 'start',
        text: '성문은 내가 지킨다. 수상한 짓만 하지 않으면 조용히 지나가라.',
        choices: [
          { id: 'about_road', label: '바깥 길은 안전한가?', next: 'road' },
          { id: 'about_orcs', label: '붉은엄니 부족에 대해 아는 것이 있나?', next: 'orcs' },
          { id: 'about_request', label: '도울 일이 있나?', next: 'request' },
          BYE,
        ],
      },
      {
        id: 'road',
        text: '숲 가장자리까지는 순찰이 돈다. 그 너머는 알아서 해라. 밤에는 되도록 나서지 마라.',
        choices: [BACK, BYE],
      },
      {
        id: 'orcs',
        text: '동쪽 협곡 너머에 붉은엄니 부족이 터를 잡았다. 아직 성문까지 온 적은 없지만, 식량이 떨어지면 어떻게 나올지 모른다.',
        choices: [BACK, BYE],
      },
      // NPC new proposal (server SRV-178 #312, not built): the contract has no quest model yet, so the
      // mock offers it as plain choices. The choice ids are this mock's guess, see client#230.
      {
        id: 'request',
        source: 'ai',
        text: '마침 잘 왔네. 숲 가장자리를 도는 순찰이 하나 비었어. 맡아 주겠나? 보수는 성문 금고에서 정해진 만큼 나간다.',
        choices: [
          { id: 'request_accept', label: '맡겠다.', next: 'accepted' },
          { id: 'request_decline', label: '지금은 곤란하다.', next: 'start' },
        ],
      },
      { id: 'accepted', text: '고맙네. 순찰을 마치면 다시 찾아오게.', choices: [] },
    ],
  },
  // Stands somewhere else: `talk_npc` on it from the gate is `NOT_AT_NPC`.
  {
    npc_id: 'forest_herbalist',
    name: '약초꾼 미라',
    role: 'herbalist',
    can_talk: true,
    location: 'north_forest',
    tree: [{ id: 'start', text: '숲에는 쓸 만한 풀이 많지.', choices: [BYE] }],
  },
];

const npcById = (id: string | undefined) => NPCS.find((n) => n.npc_id === id);

/** NPCs where the character stands; the mock's gate is where the shop and the tavern are. */
export const npcsHere = (ctx: Ctx): NpcHere[] =>
  atShop(ctx)
    ? NPCS.filter((n) => n.location === 'gate').map(({ npc_id, name, role, can_talk }) => ({
        npc_id,
        name,
        role,
        can_talk,
      }))
    : [];

const classChoices = (state: WorldState): TreeChoice[] =>
  (state.character.class_options ?? []).map((o) => ({
    id: `pick_${o.job}`,
    label: `${jobLabel(o.job)}의 길을 걷겠다.`,
  }));

/** Text and choices of a node. Class picks appear only for classes the character can take now. */
function view(state: WorldState, d: MockDialogue, nodeId: string) {
  const node = npcById(d.npcId)!.tree.find((n) => n.id === nodeId)!;
  if (nodeId !== 'classes') return node;
  const picks = classChoices(state);
  return {
    ...node,
    text:
      picks.length > 0
        ? '길을 하나 골라 보게. 한번 고르면 되돌릴 수 없네.'
        : '아직은 때가 아니군. 더 걸어 보게.',
    choices: [...picks, ...node.choices],
  };
}

const choicesOf = (state: WorldState, d: MockDialogue): DialogueChoice[] =>
  view(state, d, d.node).choices.map(({ id, label }) => ({ choice_id: id, label }));

/** Dialogue events are read-only: they take a `seq` but never bump `state_version`. */
function emit(state: WorldState, body: Parameters<typeof confirm>[1], text: string): void {
  state.seq += 1;
  state.events.push({ seq: state.seq, state_version: state.version, text, ...body });
}

/** Event text format `"{NPC name}: {line}"` (server fixture dialogue/event_dialogue_line.json); `logged` false = not a log line (empty text). */
function say(state: WorldState, d: MockDialogue, node: string, logged: boolean): void {
  d.node = node;
  const v = view(state, d, node);
  const ends = v.choices.length === 0;
  emit(
    state,
    {
      kind: 'dialogue_line',
      payload: {
        dialogue_id: d.id,
        npc_id: d.npcId,
        line: { text: v.text, source: 'source' in v && v.source ? v.source : 'template' },
        choices: choicesOf(state, d),
        ...(ends ? { ends: true } : {}),
      },
    },
    logged ? `${npcById(d.npcId)!.name}: ${v.text}` : '',
  );
  if (ends) close(state, d, 'completed');
}

function close(state: WorldState, d: MockDialogue, outcome: DialogueOutcome): void {
  state.p2.dialogue = null;
  state.p2.closedDialogues.push(d.id);
  emit(
    state,
    { kind: 'dialogue_ended', payload: { dialogue_id: d.id, outcome } },
    '대화가 끝났다.',
  );
}

export function talkNpc(ctx: Ctx, npcId: string | undefined): MockResponse {
  const { state } = ctx;
  const npc = npcById(npcId);
  if (!npc) return reject(state, 'TARGET_NOT_FOUND', '그런 사람은 알지 못한다.');
  if (!npcsHere(ctx).some((n) => n.npc_id === npc.npc_id)) {
    return reject(state, 'NOT_AT_NPC', '그 사람은 여기에 없다.');
  }
  if (state.encounter) return reject(state, 'INVALID_ACTION', '지금은 말을 걸 수 없다.');
  // Another talk is still open: the server closes it first.
  if (state.p2.dialogue) close(state, state.p2.dialogue, 'interrupted');
  state.p2.dialogueSeq += 1;
  const d: MockDialogue = { id: `dlg_${state.p2.dialogueSeq}`, npcId: npc.npc_id, node: 'start' };
  state.p2.dialogue = d;
  say(state, d, 'start', true);
  return accept(state, null, 0);
}

/** The captain's errand is a part-time job (design/35 §3): repeatable, at most 3 a day, taken once at a time. */
const PART_TIME_LIMIT = 3;

function acceptErrand(state: WorldState, npcId: string): void {
  if (state.p2.quests.some((q) => q.quest_id === 'rat_cull')) return;
  const quest = {
    quest_id: 'rat_cull',
    title: '성문 밖 쥐잡이',
    npc_id: npcId,
    progress: 0,
    goal: 2,
    repeatable: true,
    daily_limit: PART_TIME_LIMIT,
    done_today: 0,
  };
  state.p2.quests.push(quest);
  confirm(
    state,
    {
      kind: 'quest_accepted',
      payload: { quest_id: quest.quest_id, title: quest.title, npc_id: npcId, goal: quest.goal },
    },
    `의뢰를 맡았다: ${quest.title}`,
  );
  // The errand comes with a pass: a key item that goes when the quest ends (D-208).
  grantKeyItem(state, 'gate_pass', 1);
}
export function dialogueChoose(
  ctx: Ctx,
  dialogueId: string | undefined,
  choiceId: string | undefined,
): MockResponse {
  const { state } = ctx;
  const d = state.p2.dialogue;
  if (!d || d.id !== dialogueId) return reject(state, 'TARGET_NOT_FOUND', '그런 대화는 없다.');
  const choice = choicesOf(state, d).find((c) => c.choice_id === choiceId);
  if (!choice) return reject(state, 'INVALID_ACTION', '그 대답은 지금 고를 수 없다.');
  // A choice tied to an action goes through the same check as the plain action; a refusal keeps the talk where it is.
  if (choice.choice_id.startsWith('pick_')) {
    const job = choice.choice_id.slice('pick_'.length) as Job;
    const res = chooseClass(ctx, job, state.character.job !== 'adventurer');
    if (res.status !== 200) return res;
    say(state, d, 'chosen', false);
    return accept(state, null, 0);
  }
  if (choiceId === 'request_accept') acceptErrand(state, d.npcId);
  const next = view(state, d, d.node).choices.find((c) => c.id === choiceId)?.next;
  if (next) say(state, d, next, false);
  else close(state, d, 'completed');
  return accept(state, null, 0);
}

export function dialogueEnd({ state }: Ctx, dialogueId: string | undefined): MockResponse {
  const d = state.p2.dialogue;
  if (d && d.id === dialogueId) {
    close(state, d, 'left');
    return accept(state, null, 0);
  }
  // Closing an already closed talk answers the same and adds no event.
  if (dialogueId && state.p2.closedDialogues.includes(dialogueId)) return accept(state, null, 0);
  return reject(state, 'TARGET_NOT_FOUND', '그런 대화는 없다.');
}

/** `talk_npc` on offer while somebody can be talked to; the two answers only inside a talk. */
export function dialogueActions(ctx: Ctx): ('talk_npc' | 'dialogue_choose' | 'dialogue_end')[] {
  const { state } = ctx;
  const out: ('talk_npc' | 'dialogue_choose' | 'dialogue_end')[] = [];
  if (npcsHere(ctx).some((n) => n.can_talk) && !state.encounter) out.push('talk_npc');
  if (state.p2.dialogue) out.push('dialogue_choose', 'dialogue_end');
  return out;
}

/** The server opens a class offer (an NPC, a realization or an event); it has no time limit. */
export function offerClass(
  state: WorldState,
  classId: string,
  source: ClassOffer['source'],
  text: string,
  fromNpcId?: string,
): ClassOffer {
  const offer: ClassOffer = {
    offer_id: `offer_${source}_${classId}`,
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
  confirm(
    state,
    { kind: 'class_offer_withdrawn', payload: { offer_id: offerId } },
    '제안이 사라졌다.',
  );
  return true;
}
