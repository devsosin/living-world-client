import type { WorldClock } from './clock';
import type { MapPoint } from './map';
import {
  PARTY_MAX_MEMBERS,
  type Party,
  type PartyInvite,
  type PartyMember,
  type PartyMove,
} from './party';
import type { WorldSnapshot } from './snapshot';
import type { EntityId } from './types';

/** The party this character is in, if any. */
export function partyOf(snapshot: Pick<WorldSnapshot, 'party'>): Party | null {
  return snapshot.party ?? null;
}

export function isLeader(party: Party, me: EntityId): boolean {
  return party.leader === me;
}

/** Received invites, soonest to expire first. */
export function receivedInvites(snapshot: Pick<WorldSnapshot, 'party_invites'>): PartyInvite[] {
  return [...(snapshot.party_invites ?? [])].sort((a, b) => a.expires_at_ms - b.expires_at_ms);
}

/** Places left for new members, counting invites still waiting (D-186: sends are capped at the free places). */
export function freePlaces(party: Party): number {
  return Math.max(
    0,
    PARTY_MAX_MEMBERS - party.members.length - (party.pending_invites?.length ?? 0),
  );
}

export interface MemberRow {
  member: PartyMember;
  isLeader: boolean;
  isMe: boolean;
  /** "접속 중" / "오프라인" */
  presence: string;
}

/** Members in join order (the server's order), with the leader and the viewer marked. */
export function memberRows(party: Party, me: EntityId): MemberRow[] {
  return party.members.map((member) => ({
    member,
    isLeader: member.character_ref === party.leader,
    isMe: member.character_ref === me,
    presence: member.online ? '접속 중' : '오프라인',
  }));
}

export function onlineCount(party: Party): number {
  return party.members.filter((m) => m.online).length;
}

/**
 * Whole seconds left until a server wall-clock deadline, from the snapshot's clock reading: the
 * snapshot's `server_time_ms` plus the local time since it arrived, so client/server skew does not
 * matter. Display only; the server decides when something expires.
 */
export function secondsLeft(
  expiresAtMs: number,
  clock: WorldClock,
  receivedAtMs: number,
  nowMs: number,
): number {
  const serverNow = clock.server_time_ms + Math.max(0, nowMs - receivedAtMs);
  return Math.max(0, Math.ceil((expiresAtMs - serverNow) / 1000));
}

/** "0:42" */
export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Invite names are trimmed; empty ones are not sent. */
export function inviteName(raw: string): string | null {
  const name = raw.trim();
  return name.length > 0 ? name : null;
}

/** A member's answer in a running ready check. */
export type ReadyState = 'ready' | 'waiting' | 'offline';

export interface ReadyRow {
  name: string;
  state: ReadyState;
  isMe: boolean;
}

export interface MoveSummary {
  phase: PartyMove['state'];
  /** Place name, or "(x, y)". */
  where: string;
  proposer: string;
  /** "3.2 km/h · 도윤 기준" */
  speed: string;
  /** `ready_check`: each member's answer, in join order. */
  rows: ReadyRow[];
  /** This character's own answer in the check (`false` once it answered "not ready" or never answered). */
  iAmReady: boolean;
  /** `departed`: this character travels with the party (can split off). */
  iTravel: boolean;
  /** `departed`: members who stayed behind. */
  stayed: string[];
}

const nameOf = (party: Party, id: EntityId) =>
  party.members.find((m) => m.character_ref === id)?.name ?? '파티원';

/** What the joint-move card shows; `null` when the party has no joint move running. */
export function moveSummary(party: Party, me: EntityId): MoveSummary | null {
  const move = party.move;
  if (!move) return null;
  const travellers = new Set(move.participants ?? []);
  return {
    phase: move.state,
    where: move.target_name ?? `(${Math.round(move.target.x)}, ${Math.round(move.target.y)})`,
    proposer: nameOf(party, move.proposed_by),
    speed: `${move.speed_kmh} km/h · ${nameOf(party, move.slowest)} 기준`,
    rows: party.members.map((m) => ({
      name: m.name,
      isMe: m.character_ref === me,
      state: !m.online ? 'offline' : m.ready ? 'ready' : 'waiting',
    })),
    iAmReady: party.members.find((m) => m.character_ref === me)?.ready ?? false,
    iTravel: travellers.has(me),
    stayed: party.members.filter((m) => !travellers.has(m.character_ref)).map((m) => m.name),
  };
}

/** A party member to draw on the map (the viewer is drawn as the player marker). */
export interface PartyPin {
  id: EntityId;
  name: string;
  point: MapPoint;
  online: boolean;
}

export function partyPins(party: Party | null, me: EntityId): PartyPin[] {
  if (!party) return [];
  return party.members.flatMap((m) =>
    m.character_ref !== me && m.pos
      ? [{ id: m.character_ref, name: m.name, point: m.pos, online: m.online }]
      : [],
  );
}
