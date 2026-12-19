import type { ActionId } from '@/domain/actions';
import { placePlayer } from '@/domain/mapPosition';
import type { MapPoint } from '@/domain/map';
import type { MoveMode } from '@/domain/path';
import {
  PARTY_MAX_MEMBERS,
  READY_CHECK_SECONDS,
  type Party,
  type PartyInvite,
  type PartyMember,
  type PartyMove,
  type PartyPlayer,
} from '@/domain/party';
import type { EntityId } from '@/domain/types';
import type { MockResponse } from './idempotency';
import { cancelMove } from './moveActions';
import { previewPath, startPointMove } from './pointMoves';
import { MOCK_MAP } from './seed';
import { accept, confirm, reject, type Ctx, type WorldState } from './worldState';

/** Real-time invite lifetime (design/12 D-186; server `INVITE_TTL_MS`). */
export const INVITE_TTL_MS = 60_000;

/** The server's party tick: an expired invite is removed (and `party_invite_ended` sent) up to this much later. */
export const PARTY_TICK_MS = 5_000;

/** The other players of the mock world: they answer through the dev shortcuts below, not on their own. */
export const MOCK_PLAYERS: readonly { id: EntityId; name: string }[] = [
  { id: 201, name: '하린' },
  { id: 202, name: '도윤' },
  { id: 203, name: '서아' },
  { id: 204, name: '민재' },
];

/** A member plus what the server would send in `snapshot.players` (vitals, point). */
export interface MockMember extends PartyMember {
  pos: { x: number; y: number };
  hp: number;
  max_hp: number;
  mp: number;
  max_mp: number;
  /** Joint-move ready-check answer. */
  ready: boolean;
}

/** A received invite plus the party it belongs to (the server keeps that, the wire does not send it). */
export interface MockInvite extends PartyInvite {
  party_id: number;
}

/**
 * Mock party book of this character's view: its party, the invites it sent (the server does not
 * list them to the leader; the mock keeps them to answer `PARTY_FULL`) and the ones it got.
 */
export interface MockParty {
  party: { id: number; leader: EntityId; members: MockMember[] } | null;
  sent: { invite_id: number; to: EntityId; expires_at_ms: number }[];
  received: MockInvite[];
  lastId: number;
  /** Joint move (D-187; server #540). */
  move: MockMove | null;
}

/** A joint move of the mock party; the ready answers live on the members, the speed is worked out on demand. */
interface MockMove {
  move_id: string;
  state: PartyMove['state'];
  target: MapPoint;
  mode: MoveMode;
  proposed_by: EntityId;
  deadline_ms: number;
  participants: EntityId[];
}

/** Walking speed of each mock player in km/h (the slowest sets the party's pace). */
const SPEED_KMH: Record<EntityId, number> = { 1: 4, 201: 4, 202: 3.2, 203: 4.4, 204: 4 };

export function createParty(): MockParty {
  return { party: null, sent: [], received: [], lastId: 0, move: null };
}

const playerNamed = (name: string | undefined) => MOCK_PLAYERS.find((p) => p.name === name);

function newMember(id: EntityId, name: string, pos: { x: number; y: number }): MockMember {
  return {
    character_ref: id,
    name,
    online: true,
    pos,
    hp: 100,
    max_hp: 100,
    mp: 30,
    max_mp: 30,
    ready: false,
  };
}

/** The snapshot's `party` as this character sees it. */
export function partyView(state: WorldState): Party | null {
  const book = state.party;
  if (!book.party) return null;
  const { id, leader, members } = book.party;
  return {
    id,
    leader,
    members: members.map((m) => ({
      character_ref: m.character_ref,
      name: m.name,
      online: m.online,
    })),
    ...(state.party.move ? { move: moveView(state) } : {}),
  };
}

function moveView(state: WorldState): PartyMove | null {
  const { move, party } = state.party;
  if (!move || !party) return null;
  const pool =
    move.state === 'departed'
      ? party.members.filter((m) => move.participants.includes(m.character_ref))
      : party.members.filter((m) => m.online);
  const slowest = pool.reduce(
    (a, b) => (speedOf(b) < speedOf(a) ? b : a),
    pool[0] ?? party.members[0]!,
  );
  const place = MOCK_MAP.locations.find(
    (l) => l.point.x === move.target.x && l.point.y === move.target.y,
  );
  return {
    move_id: move.move_id,
    state: move.state,
    target: move.target,
    ...(place ? { target_name: place.name } : {}),
    proposed_by: move.proposed_by,
    mode: move.mode,
    ...(move.state === 'ready_check'
      ? {
          deadline_ms: move.deadline_ms,
          ready: party.members.filter((m) => m.ready).map((m) => m.character_ref),
        }
      : {}),
    speed_kmh: speedOf(slowest),
    slowest: slowest.character_ref,
    ...(move.state === 'departed' ? { participants: [...move.participants] } : {}),
  };
}

const speedOf = (m: { character_ref: EntityId }) => SPEED_KMH[m.character_ref] ?? 4;

/** The snapshot's `players`: the other party members, exact (`visibility: 'party'`). */
export function playersView(state: WorldState): PartyPlayer[] {
  const members = state.party.party?.members ?? [];
  return members
    .filter((m) => m.character_ref !== state.character.id)
    .map((m) => ({
      visibility: 'party',
      id: m.character_ref,
      name: m.name,
      job: 'adventurer',
      point: { ...m.pos },
      hp: m.hp,
      max_hp: m.max_hp,
      mp: m.mp,
      max_mp: m.max_mp,
      online: m.online,
    }));
}

export function receivedView(state: WorldState): PartyInvite[] {
  return state.party.received.map(({ invite_id, from, from_name, expires_at_ms }) => ({
    invite_id,
    from,
    from_name,
    expires_at_ms,
  }));
}

/** Actions the server would list now (`available_actions`). */
export function partyActions(state: WorldState): ActionId[] {
  const { party, received } = state.party;
  if (!party) {
    return received.length > 0
      ? ['party_create', 'party_accept', 'party_decline']
      : ['party_create'];
  }
  // The server lists these to the leader without looking at free places or member count.
  const mine = party.leader === state.character.id;
  const actions: ActionId[] = ['party_leave'];
  if (mine) actions.push('party_invite', 'party_disband', 'party_kick', 'party_transfer');
  const { move } = state.party;
  if (move?.state === 'ready_check') actions.push('party_ready');
  else if (move?.participants.includes(state.character.id)) actions.push('party_split');
  else if (!move && mine && onlineMembers(state) > 1 && !state.movement && !state.encounter) {
    actions.push('party_propose_move');
  }
  return actions;
}

const updated = (state: WorldState, text: string) =>
  confirm(state, { kind: 'party_updated', payload: { party: partyView(state) } }, text);

/**
 * Drops what ran out by `nowMs` (real time). Like the server's 5 s tick, an invite lingers
 * (answering it is `INVITE_EXPIRED`) until the tick removes it and tells the invitee. Not mocked:
 * members offline for 30 min / a leader offline for 120 s.
 */
export function settleParty(ctx: Ctx, nowMs: number): void {
  const { state } = ctx;
  const book = state.party;
  for (const inv of book.received.filter((i) => i.expires_at_ms + PARTY_TICK_MS <= nowMs)) {
    book.received = book.received.filter((i) => i !== inv);
    confirm(
      state,
      { kind: 'party_invite_ended', payload: { invite_id: inv.invite_id, reason: 'expired' } },
      `${inv.from_name}의 파티 초대가 만료되었다.`,
    );
  }
  // The server tells only the invitee when an invite lapses; the leader's view does not change.
  book.sent = book.sent.filter((i) => i.expires_at_ms + PARTY_TICK_MS > nowMs);
  const { move } = book;
  if (move?.state === 'ready_check' && move.deadline_ms <= nowMs) depart(ctx);
  // A travelling party's move is over once this character's own move is (arrival or a stop).
  else if (move?.state === 'departed' && !state.movement) book.move = null;
}

const live = <T extends { expires_at_ms: number }>(list: T[], nowMs: number) =>
  list.filter((i) => i.expires_at_ms > nowMs);

export function createPartyAction(ctx: Ctx): MockResponse {
  const { state } = ctx;
  if (state.party.party) return reject(state, 'ALREADY_IN_PARTY', '이미 파티에 속해 있습니다.');
  makeParty(state);
  updated(state, `${state.character.name}이(가) 파티를 만들었다.`);
  return accept(state, null, 0);
}

function makeParty(state: WorldState): void {
  const me = state.character;
  state.party.lastId += 1;
  state.party.party = {
    id: state.party.lastId,
    leader: me.id,
    members: [newMember(me.id, me.name, positionOf(state))],
  };
}

/** `target` is a character name or a character id (the server accepts both). */
export function invite(ctx: Ctx, nowMs: number, target: string | undefined): MockResponse {
  const { state } = ctx;
  const raw = target?.trim();
  const other = MOCK_PLAYERS.find((p) => p.name === raw || String(p.id) === raw);
  if (!other) return reject(state, 'TARGET_NOT_FOUND', '그런 이름의 모험가를 찾지 못했습니다.');
  // The server creates the party first when there is none, and undoes that when the invite fails.
  const created = !state.party.party;
  if (created) makeParty(state);
  const { party } = state.party;
  const fail = (code: Parameters<typeof reject>[1], message: string) => {
    if (created) state.party.party = null;
    return reject(state, code, message);
  };
  if (!party) return fail('INVALID_ACTION', '먼저 파티를 만드세요.');
  if (party.leader !== state.character.id) {
    return fail('NOT_PARTY_LEADER', '파티장만 초대할 수 있습니다.');
  }
  if (party.members.some((m) => m.character_ref === other.id)) {
    return fail('ALREADY_IN_PARTY', `${other.name}은(는) 이미 파티원입니다.`);
  }
  const sent = live(state.party.sent, nowMs);
  if (sent.some((i) => i.to === other.id)) {
    return fail('INVALID_ACTION', `${other.name}에게 이미 초대를 보냈습니다.`);
  }
  if (party.members.length + sent.length >= PARTY_MAX_MEMBERS) {
    return fail('PARTY_FULL', '파티에 자리가 없습니다.');
  }
  state.party.lastId += 1;
  state.party.sent.push({
    invite_id: state.party.lastId,
    to: other.id,
    expires_at_ms: nowMs + INVITE_TTL_MS,
  });
  updated(state, `${created ? '파티를 만들고 ' : ''}${other.name}에게 파티 초대를 보냈다.`);
  return accept(state, null, 0);
}

export function acceptInvite(ctx: Ctx, nowMs: number, id: string | undefined): MockResponse {
  const { state } = ctx;
  const book = state.party;
  const inv = book.received.find((i) => String(i.invite_id) === id);
  // Not mine / unknown / already removed by the tick: one answer, so no one can probe other invites.
  if (!inv) return reject(state, 'INVALID_ACTION', '그런 초대가 없습니다.');
  if (inv.expires_at_ms <= nowMs) return reject(state, 'INVITE_EXPIRED', '초대가 만료되었습니다.');
  if (book.party) return reject(state, 'ALREADY_IN_PARTY', '이미 파티에 속해 있습니다.');
  const host = MOCK_PLAYERS.find((p) => p.id === inv.from);
  const me = state.character;
  const others = book.received.filter((i) => i !== inv);
  book.received = [];
  book.party = {
    id: inv.party_id,
    leader: inv.from,
    members: [
      newMember(inv.from, host?.name ?? inv.from_name, { x: 52, y: 48 }),
      newMember(me.id, me.name, positionOf(state)),
    ],
  };
  // The accepted invite just disappears from the snapshot; the person's other invites end `cancelled`.
  for (const other of others) {
    confirm(
      state,
      { kind: 'party_invite_ended', payload: { invite_id: other.invite_id, reason: 'cancelled' } },
      `${other.from_name}의 파티 초대가 취소되었다.`,
    );
  }
  updated(state, `${me.name}이(가) ${inv.from_name}의 파티에 들어왔다.`);
  return accept(state, null, 0);
}

export function declineInvite(ctx: Ctx, nowMs: number, id: string | undefined): MockResponse {
  const { state } = ctx;
  const inv = state.party.received.find((i) => String(i.invite_id) === id);
  if (!inv) return reject(state, 'INVALID_ACTION', '그런 초대가 없습니다.');
  if (inv.expires_at_ms <= nowMs) return reject(state, 'INVITE_EXPIRED', '초대가 만료되었습니다.');
  state.party.received = state.party.received.filter((i) => i !== inv);
  confirm(
    state,
    { kind: 'party_invite_ended', payload: { invite_id: inv.invite_id, reason: 'declined' } },
    `${inv.from_name}의 파티 초대를 거절했다.`,
  );
  return accept(state, null, 0);
}

export function leave(ctx: Ctx): MockResponse {
  const { state } = ctx;
  const { party } = state.party;
  if (!party) return reject(state, 'INVALID_ACTION', '파티에 속해 있지 않습니다.');
  const me = state.character;
  const rest = party.members.filter((m) => m.character_ref !== me.id);
  state.party.party = null;
  state.party.move = null;
  state.party.sent = [];
  // One member left is not a party any more (D-186); for the others the server would send their own view.
  confirm(
    state,
    { kind: 'party_updated', payload: { party: null } },
    rest.length < 2 ? '파티가 해산되었다.' : `${me.name}이(가) 파티를 떠났다.`,
  );
  return accept(state, null, 0);
}

/** The leader dissolves the party (and its open invites). */
export function disband(ctx: Ctx): MockResponse {
  const { state } = ctx;
  const denied = leaderOnly(state);
  if (denied) return denied;
  state.party.party = null;
  state.party.move = null;
  state.party.sent = [];
  confirm(state, { kind: 'party_updated', payload: { party: null } }, '파티가 해산되었다.');
  return accept(state, null, 0);
}

function leaderOnly(state: WorldState): MockResponse | null {
  const { party } = state.party;
  if (!party) return reject(state, 'INVALID_ACTION', '파티에 속해 있지 않습니다.');
  return party.leader === state.character.id
    ? null
    : reject(state, 'NOT_PARTY_LEADER', '파티장만 할 수 있습니다.');
}

/** Kick / transfer target: oneself is `INVALID_ACTION`, a stranger or non-member `TARGET_NOT_FOUND`. */
function otherMember(state: WorldState, id: string | undefined): MockMember | MockResponse {
  const target = state.party.party?.members.find((m) => String(m.character_ref) === id);
  if (!target) return reject(state, 'TARGET_NOT_FOUND', '그런 파티원이 없습니다.');
  if (target.character_ref === state.character.id) {
    return reject(state, 'INVALID_ACTION', '자기 자신에게는 할 수 없습니다.');
  }
  return target;
}

const isMember = (v: MockMember | MockResponse): v is MockMember => 'character_ref' in v;

export function kick(ctx: Ctx, id: string | undefined): MockResponse {
  const { state } = ctx;
  const denied = leaderOnly(state);
  if (denied) return denied;
  const target = otherMember(state, id);
  if (!isMember(target)) return target;
  removeMember(state, target.character_ref);
  updated(state, `${target.name}을(를) 파티에서 내보냈다.`);
  return accept(state, null, 0);
}

export function transfer(ctx: Ctx, id: string | undefined): MockResponse {
  const { state } = ctx;
  const denied = leaderOnly(state);
  if (denied) return denied;
  const target = otherMember(state, id);
  if (!isMember(target)) return target;
  if (state.party.party) state.party.party.leader = target.character_ref;
  updated(state, `${target.name}이(가) 새 파티장이 되었다.`);
  return accept(state, null, 0);
}

function removeMember(state: WorldState, id: EntityId): void {
  const { party } = state.party;
  if (!party) return;
  party.members = party.members.filter((m) => m.character_ref !== id);
  if (state.party.move) {
    state.party.move.participants = state.party.move.participants.filter((x) => x !== id);
  }
  if (party.members.length < 2) {
    state.party.party = null;
    state.party.move = null;
  } else if (party.leader === id) party.leader = party.members[0]!.character_ref;
}

const positionOf = (state: WorldState) =>
  placePlayer(MOCK_MAP, state.character.position, state.clock())?.point ?? { x: 50, y: 50 };

// --- Dev/test shortcuts: what the other players do ---

/** Another player invites this character (`party_invite_received`). */
export function receiveInvite(state: WorldState, nowMs: number, fromName: string): boolean {
  const from = playerNamed(fromName);
  if (!from || state.party.party) return false;
  state.party.lastId += 1;
  const invite: MockInvite = {
    invite_id: state.party.lastId,
    party_id: 900 + state.party.lastId,
    from: from.id,
    from_name: from.name,
    expires_at_ms: nowMs + INVITE_TTL_MS,
  };
  state.party.received.push(invite);
  confirm(
    state,
    {
      kind: 'party_invite_received',
      payload: {
        invite: {
          invite_id: invite.invite_id,
          from: invite.from,
          from_name: invite.from_name,
          expires_at_ms: invite.expires_at_ms,
        },
      },
    },
    `${from.name}이(가) 파티에 초대했다.`,
  );
  return true;
}

/** The invited player answers this character's invite: accepting joins, declining ends it. */
export function answerInvite(state: WorldState, name: string, accepts: boolean): boolean {
  const target = playerNamed(name);
  const sent = state.party.sent.find((i) => i.to === target?.id);
  const party = state.party.party;
  if (!target || !sent || !party) return false;
  state.party.sent = state.party.sent.filter((i) => i !== sent);
  if (accepts && party.members.length < PARTY_MAX_MEMBERS) {
    party.members.push(newMember(target.id, target.name, { x: 50, y: 50 }));
    updated(state, `${target.name}이(가) 파티에 들어왔다.`);
  } else {
    updated(state, `${target.name}이(가) 초대를 거절했다.`);
  }
  return true;
}

/** A member goes offline / comes back (`presence`). */
export function setMemberOnline(state: WorldState, name: string, online: boolean): boolean {
  const m = state.party.party?.members.find((x) => x.name === name);
  if (!m || m.character_ref === state.character.id) return false;
  m.online = online;
  updated(state, online ? `${name}이(가) 다시 접속했다.` : `${name}의 접속이 끊겼다.`);
  return true;
}

// --- Joint move (D-187; server #540) ---

const onlineMembers = (state: WorldState) =>
  state.party.party?.members.filter((m) => m.online).length ?? 0;

/** Leader proposes a destination: a 30 s real-time ready check; the proposer is ready at once. */
export function proposeMove(
  ctx: Ctx,
  nowMs: number,
  target: MapPoint | undefined,
  mode: MoveMode = 'walk',
): MockResponse {
  const { state } = ctx;
  const denied = leaderOnly(state);
  if (denied) return denied;
  if (state.party.move) {
    return reject(state, 'INVALID_ACTION', '이미 진행 중인 파티 이동이 있습니다.');
  }
  if (onlineMembers(state) < 2) {
    return reject(state, 'INVALID_ACTION', '함께 갈 접속 중인 파티원이 없습니다.');
  }
  if (state.movement || state.encounter) {
    return reject(state, 'INVALID_ACTION', '지금은 파티 이동을 제안할 수 없습니다.');
  }
  const planned = previewPath(ctx, target, mode);
  if (planned.status !== 200 || !target) {
    return planned.body.status === 'rejected'
      ? reject(state, planned.body.code, planned.body.message)
      : reject(state, 'INVALID_ACTION', '목적지가 필요합니다.');
  }
  const party = state.party.party!;
  for (const m of party.members) m.ready = m.character_ref === state.character.id;
  state.party.lastId += 1;
  state.party.move = {
    move_id: `pm_${state.party.lastId}`,
    state: 'ready_check',
    target: { ...target },
    mode,
    proposed_by: state.character.id,
    deadline_ms: nowMs + READY_CHECK_SECONDS * 1000,
    participants: [],
  };
  const view = moveView(state)!;
  confirm(
    state,
    { kind: 'party_move_proposed', payload: { move: view } },
    `${state.character.name}이(가) 함께 이동하자고 제안했다. (${view.target_name ?? `${target.x}, ${target.y}`})`,
  );
  return accept(state, null, 0);
}

/** This character answers the ready check; everyone online ready → the party leaves at once. */
export function readyForMove(
  ctx: Ctx,
  id: string | undefined,
  ready: boolean | undefined,
): MockResponse {
  const { state } = ctx;
  const move = state.party.move;
  const me = state.party.party?.members.find((m) => m.character_ref === state.character.id);
  if (!move || move.move_id !== id || move.state !== 'ready_check' || !me) {
    return reject(state, 'TARGET_NOT_FOUND', '준비 확인이 이미 끝났습니다.');
  }
  return setReady(ctx, me, ready !== false);
}

function setReady(ctx: Ctx, member: MockMember, ready: boolean): MockResponse {
  const { state } = ctx;
  member.ready = ready;
  confirm(
    state,
    {
      kind: 'party_move_ready',
      payload: { move_id: state.party.move!.move_id, member: member.character_ref, ready },
    },
    `${member.name}이(가) ${ready ? '준비했다' : '준비를 취소했다'}.`,
  );
  const everyone = state.party.party!.members.filter((m) => m.online).every((m) => m.ready);
  if (everyone) depart(ctx);
  return accept(state, null, 0);
}

/** The party leaves: those ready and online travel (this character's own move starts), the rest stay. */
function depart(ctx: Ctx): void {
  const { state } = ctx;
  const { party, move } = state.party;
  if (!party || !move) return;
  const going = party.members.filter((m) => m.online && m.ready);
  if (going.length === 0) {
    // Nobody can leave: the check is cancelled.
    const { move_id } = move;
    state.party.move = null;
    for (const m of party.members) m.ready = false;
    confirm(
      state,
      { kind: 'party_move_ended', payload: { move_id, reason: 'cancelled' } },
      '파티 이동이 취소되었다.',
    );
    return;
  }
  const stayed = party.members.filter((m) => !going.includes(m)).map((m) => m.character_ref);
  for (const m of party.members) m.ready = false;
  move.participants = going.map((m) => m.character_ref);
  move.state = 'departed';
  // The server derives the departed move: its id carries the departure game second.
  move.move_id = `pm_d${ctx.gameSeconds()}`;
  const view = moveView(state)!;
  const travels = move.participants.includes(state.character.id);
  if (travels) {
    startPointMove(ctx, move.target, move.mode);
    // The move has started: the departure event is the one that carries the new version.
  } else {
    state.party.move = null;
  }
  confirm(
    state,
    { kind: 'party_move_departed', payload: { move: view, stayed } },
    `파티가 출발했다. 파티 속도는 ${view.speed_kmh} km/h.`,
  );
}

/** "따로 가기": this character stops where it is and stays in the party. */
export function splitOff(ctx: Ctx, id: string | undefined): MockResponse {
  const { state } = ctx;
  const move = state.party.move;
  if (!move || move.move_id !== id || !move.participants.includes(state.character.id)) {
    return reject(state, 'TARGET_NOT_FOUND', '함께 가는 이동이 아닙니다.');
  }
  if (state.movement) cancelMove(ctx);
  move.participants = move.participants.filter((x) => x !== state.character.id);
  state.party.move = null;
  confirm(
    state,
    { kind: 'party_move_ended', payload: { move_id: move.move_id, reason: 'split' } },
    `${state.character.name}이(가) 따로 가기로 했다. 제자리에 남는다.`,
  );
  return accept(state, null, 0);
}

/** Dev/test shortcut: another member answers the running ready check. */
export function answerMove(ctx: Ctx, name: string, ready: boolean): boolean {
  const member = ctx.state.party.party?.members.find((m) => m.name === name);
  if (!member || !member.online || member.character_ref === ctx.state.character.id) return false;
  if (ctx.state.party.move?.state !== 'ready_check') return false;
  setReady(ctx, member, ready);
  return true;
}

/** Dev/test shortcut: this character leads a party with the first `others` mock players (a joint battle needs members to name). */
export function seedParty(state: WorldState, others: number): boolean {
  const members = MOCK_PLAYERS.slice(0, Math.max(0, others));
  if (state.party.party || members.length === 0) return false;
  const me = state.character;
  state.party.party = {
    id: 9,
    leader: me.id,
    members: [
      newMember(me.id, me.name, positionOf(state)),
      ...members.map((p, i) => newMember(p.id, p.name, { x: 52 + i, y: 48 })),
    ],
  };
  return true;
}
