import type { ActionId } from '@/domain/actions';
import { placePlayer } from '@/domain/mapPosition';
import { PARTY_MAX_MEMBERS, type Party, type PartyInvite, type PartyMember } from '@/domain/party';
import { freePlaces } from '@/domain/partyView';
import type { EntityId } from '@/domain/types';
import type { MockResponse } from './idempotency';
import { MOCK_MAP } from './seed';
import { accept, confirm, reject, type Ctx, type WorldState } from './worldState';

/** Real-time invite lifetime (design/12 D-186). */
export const INVITE_TTL_MS = 60_000;

/** The other players of the mock world: they answer through the dev shortcuts below, not on their own. */
export const MOCK_PLAYERS: readonly { id: EntityId; name: string }[] = [
  { id: 201, name: '하린' },
  { id: 202, name: '도윤' },
  { id: 203, name: '서아' },
  { id: 204, name: '민재' },
];

type MockMember = PartyMember;

/** Mock party book of this character's view: its party, the invites it sent and the ones it got. */
export interface MockParty {
  party: { id: number; leader: EntityId; members: MockMember[] } | null;
  sent: { invite_id: number; to: EntityId; expires_at_ms: number }[];
  received: PartyInvite[];
  lastId: number;
}

export function createParty(): MockParty {
  return { party: null, sent: [], received: [], lastId: 0 };
}

const playerName = (id: EntityId) => MOCK_PLAYERS.find((p) => p.id === id)?.name ?? `#${id}`;
const playerNamed = (name: string | undefined) => MOCK_PLAYERS.find((p) => p.name === name);

function newMember(id: EntityId, name: string, pos: { x: number; y: number }): MockMember {
  return { character_ref: id, name, online: true, pos, hp_ratio: 1, mp_ratio: 1, ready: false };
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
      pos: m.pos,
      hp_ratio: m.hp_ratio,
      mp_ratio: m.mp_ratio,
      ready: m.ready,
    })),
    pending_invites: book.sent.map((i) => ({
      invite_id: i.invite_id,
      to_name: playerName(i.to),
      expires_at_ms: i.expires_at_ms,
    })),
  };
}

export function receivedView(state: WorldState): PartyInvite[] {
  return structuredClone(state.party.received);
}

/** Actions the server would list now (`available_actions`). */
export function partyActions(state: WorldState): ActionId[] {
  const { party, received } = state.party;
  if (!party) {
    return received.length > 0
      ? ['party_create', 'party_accept', 'party_decline']
      : ['party_create'];
  }
  const view = partyView(state);
  const mine = party.leader === state.character.id;
  const actions: ActionId[] = ['party_leave'];
  if (mine && view && freePlaces(view) > 0) actions.push('party_invite');
  if (mine && party.members.length > 1) actions.push('party_kick', 'party_transfer');
  return actions;
}

const updated = (state: WorldState, text: string) =>
  confirm(state, { kind: 'party_updated', payload: { party: partyView(state) } }, text);

/** Drops what ran out by `nowMs` (real time): invites after 60 s, members offline for 30 min / a leader offline for 120 s. */
export function settleParty(state: WorldState, nowMs: number): void {
  const book = state.party;
  for (const inv of book.received.filter((i) => i.expires_at_ms <= nowMs)) {
    book.received = book.received.filter((i) => i !== inv);
    confirm(
      state,
      { kind: 'party_invite_ended', payload: { invite_id: inv.invite_id, reason: 'expired' } },
      `${inv.from_name}의 파티 초대가 만료되었다.`,
    );
  }
  const lapsed = book.sent.filter((i) => i.expires_at_ms <= nowMs);
  if (lapsed.length > 0) {
    book.sent = book.sent.filter((i) => !lapsed.includes(i));
    updated(state, `${lapsed.map((i) => playerName(i.to)).join(', ')}에게 보낸 초대가 만료되었다.`);
  }
}

export function createPartyAction(ctx: Ctx): MockResponse {
  const { state } = ctx;
  if (state.party.party) return reject(state, 'ALREADY_IN_PARTY', '이미 파티에 속해 있습니다.');
  const me = state.character;
  state.party.lastId += 1;
  state.party.party = {
    id: state.party.lastId,
    leader: me.id,
    members: [newMember(me.id, me.name, positionOf(state))],
  };
  updated(state, `${me.name}이(가) 파티를 만들었다.`);
  return accept(state, null, 0);
}

export function invite(ctx: Ctx, nowMs: number, name: string | undefined): MockResponse {
  const { state } = ctx;
  const { party } = state.party;
  const view = partyView(state);
  if (!party || !view) return reject(state, 'INVALID_ACTION', '먼저 파티를 만드세요.');
  if (party.leader !== state.character.id) {
    return reject(state, 'NOT_PARTY_LEADER', '파티장만 초대할 수 있습니다.');
  }
  const target = playerNamed(name?.trim());
  if (!target) return reject(state, 'TARGET_NOT_FOUND', '그런 이름의 모험가를 찾지 못했습니다.');
  if (freePlaces(view) === 0) return reject(state, 'PARTY_FULL', '파티에 자리가 없습니다.');
  if (party.members.some((m) => m.character_ref === target.id)) {
    return reject(state, 'ALREADY_IN_PARTY', `${target.name}은(는) 이미 파티원입니다.`);
  }
  if (state.party.sent.some((i) => i.to === target.id)) {
    return reject(state, 'INVALID_ACTION', `${target.name}에게 이미 초대를 보냈습니다.`);
  }
  state.party.lastId += 1;
  state.party.sent.push({
    invite_id: state.party.lastId,
    to: target.id,
    expires_at_ms: nowMs + INVITE_TTL_MS,
  });
  updated(state, `${target.name}에게 파티 초대를 보냈다.`);
  return accept(state, null, 0);
}

export function acceptInvite(ctx: Ctx, nowMs: number, id: string | undefined): MockResponse {
  const { state } = ctx;
  const book = state.party;
  const inv = book.received.find((i) => String(i.invite_id) === id);
  if (!inv) return reject(state, 'INVITE_EXPIRED', '초대가 만료되었거나 취소되었습니다.');
  if (book.party) return reject(state, 'ALREADY_IN_PARTY', '이미 파티에 속해 있습니다.');
  if (inv.expires_at_ms <= nowMs) {
    settleParty(state, nowMs);
    return reject(state, 'INVITE_EXPIRED', '초대가 만료되었습니다.');
  }
  const host = playerNamed(inv.from_name);
  const me = state.character;
  book.received = [];
  book.party = {
    id: inv.party_id,
    leader: host?.id ?? 0,
    members: [
      newMember(host?.id ?? 0, inv.from_name, { x: 52, y: 48 }),
      newMember(me.id, me.name, positionOf(state)),
    ],
  };
  confirm(
    state,
    { kind: 'party_invite_ended', payload: { invite_id: inv.invite_id, reason: 'accepted' } },
    `${inv.from_name}의 파티에 들어갔다.`,
  );
  updated(state, `${me.name}이(가) 파티에 들어왔다.`);
  return accept(state, null, 0);
}

export function declineInvite(ctx: Ctx, id: string | undefined): MockResponse {
  const { state } = ctx;
  const inv = state.party.received.find((i) => String(i.invite_id) === id);
  if (!inv) return reject(state, 'INVITE_EXPIRED', '초대가 만료되었거나 취소되었습니다.');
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
  state.party.sent = [];
  // One member left is not a party any more (D-186); for the others the server would send their own view.
  confirm(
    state,
    { kind: 'party_updated', payload: { party: null } },
    rest.length < 2 ? '파티가 해산되었다.' : `${me.name}이(가) 파티를 떠났다.`,
  );
  return accept(state, null, 0);
}

function leaderOnly(state: WorldState): MockResponse | null {
  const { party } = state.party;
  if (!party) return reject(state, 'INVALID_ACTION', '파티에 속해 있지 않습니다.');
  return party.leader === state.character.id
    ? null
    : reject(state, 'NOT_PARTY_LEADER', '파티장만 할 수 있습니다.');
}

function memberOf(state: WorldState, id: string | undefined): MockMember | undefined {
  return state.party.party?.members.find((m) => String(m.character_ref) === id);
}

export function kick(ctx: Ctx, id: string | undefined): MockResponse {
  const { state } = ctx;
  const denied = leaderOnly(state);
  if (denied) return denied;
  const target = memberOf(state, id);
  if (!target || target.character_ref === state.character.id) {
    return reject(state, 'TARGET_NOT_FOUND', '그런 파티원이 없습니다.');
  }
  removeMember(state, target.character_ref);
  updated(state, `${target.name}을(를) 파티에서 내보냈다.`);
  return accept(state, null, 0);
}

export function transfer(ctx: Ctx, id: string | undefined): MockResponse {
  const { state } = ctx;
  const denied = leaderOnly(state);
  if (denied) return denied;
  const target = memberOf(state, id);
  if (!target || target.character_ref === state.character.id) {
    return reject(state, 'TARGET_NOT_FOUND', '그런 파티원이 없습니다.');
  }
  if (state.party.party) state.party.party.leader = target.character_ref;
  updated(state, `${target.name}이(가) 새 파티장이 되었다.`);
  return accept(state, null, 0);
}

function removeMember(state: WorldState, id: EntityId): void {
  const { party } = state.party;
  if (!party) return;
  party.members = party.members.filter((m) => m.character_ref !== id);
  if (party.members.length < 2) state.party.party = null;
  else if (party.leader === id) party.leader = party.members[0]!.character_ref;
}

const positionOf = (state: WorldState) =>
  placePlayer(MOCK_MAP, state.character.position, state.clock())?.point ?? { x: 50, y: 50 };

// --- Dev/test shortcuts: what the other players do ---

/** Another player invites this character (`party_invite_received`). */
export function receiveInvite(state: WorldState, nowMs: number, fromName: string): boolean {
  const from = playerNamed(fromName);
  if (!from || state.party.party) return false;
  state.party.lastId += 1;
  const invite: PartyInvite = {
    invite_id: state.party.lastId,
    party_id: 900 + state.party.lastId,
    from_name: from.name,
    expires_at_ms: nowMs + INVITE_TTL_MS,
  };
  state.party.received.push(invite);
  confirm(
    state,
    { kind: 'party_invite_received', payload: { invite } },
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
