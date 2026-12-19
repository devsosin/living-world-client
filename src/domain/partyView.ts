import type { WorldClock } from './clock';
import type { MapPoint } from './map';
import {
  PARTY_MAX_MEMBERS,
  type NearbyPlayer,
  type Party,
  type PartyInvite,
  type PartyMember,
  type PartyMove,
  type PartyPlayer,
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

/**
 * True while the party is below its size limit. The server also counts live invites against the
 * limit (`PARTY_FULL`) but does not list the invites a leader sent, so this is only an upper bound.
 */
export function hasRoom(party: Party): boolean {
  return party.members.length < PARTY_MAX_MEMBERS;
}

/** HP/MP of one member as the server shows it (exact values, party members only). */
export interface Vitals {
  hp: number;
  max_hp: number;
  mp: number;
  max_mp: number;
}

export interface MemberRow {
  member: PartyMember;
  isLeader: boolean;
  isMe: boolean;
  /** "접속 중" / "오프라인" */
  presence: string;
  /** Absent when the snapshot carries no `players` entry for the member (older server). */
  vitals: Vitals | null;
}

/**
 * Members in join order (the server's order), with the leader and the viewer marked. Vitals of
 * other members come from `snapshot.players` (`visibility: 'party'`), the viewer's own from the character.
 */
export function memberRows(
  party: Party,
  snapshot: Pick<WorldSnapshot, 'character' | 'players'>,
): MemberRow[] {
  const me = snapshot.character;
  const others = new Map(partyPlayers(snapshot).map((p) => [p.id, p]));
  return party.members.map((member) => {
    const isMe = member.character_ref === me.id;
    const other = others.get(member.character_ref);
    return {
      member,
      isLeader: member.character_ref === party.leader,
      isMe,
      presence: member.online ? '접속 중' : '오프라인',
      vitals: isMe
        ? { hp: me.hp, max_hp: me.stats.max_hp, mp: me.mp, max_mp: me.stats.max_mp }
        : other
          ? { hp: other.hp, max_hp: other.max_hp, mp: other.mp, max_mp: other.max_mp }
          : null,
    };
  });
}

/** `players` entries of party members (other `visibility` values, known or not, are skipped). */
export function partyPlayers(snapshot: Pick<WorldSnapshot, 'players'>): PartyPlayer[] {
  return (snapshot.players ?? []).filter((p): p is PartyPlayer => p.visibility === 'party');
}

/** `players` entries of non-party players in perception range: name, job, bearing and distance only. */
export function nearbyPlayers(snapshot: Pick<WorldSnapshot, 'players'>): NearbyPlayer[] {
  return (snapshot.players ?? []).filter((p): p is NearbyPlayer => p.visibility === 'nearby');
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
  const ready = new Set(move.ready ?? []);
  return {
    phase: move.state,
    where: move.target_name ?? `(${Math.round(move.target.x)}, ${Math.round(move.target.y)})`,
    proposer: nameOf(party, move.proposed_by),
    speed: `${move.speed_kmh} km/h · ${nameOf(party, move.slowest)} 기준`,
    rows: party.members.map((m) => ({
      name: m.name,
      isMe: m.character_ref === me,
      state: !m.online ? 'offline' : ready.has(m.character_ref) ? 'ready' : 'waiting',
    })),
    iAmReady: ready.has(me),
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
  hp: number;
  max_hp: number;
}

/** Pins of the other members, from `snapshot.players` (real: exact positions for party members). */
export function partyPins(snapshot: Pick<WorldSnapshot, 'players'>): PartyPin[] {
  return partyPlayers(snapshot).map((p) => ({
    id: p.id,
    name: p.name,
    point: p.point,
    online: p.online,
    hp: p.hp,
    max_hp: p.max_hp,
  }));
}
