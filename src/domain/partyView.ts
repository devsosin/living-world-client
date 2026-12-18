import type { WorldClock } from './clock';
import {
  PARTY_MAX_MEMBERS,
  type Party,
  type PartyInvite,
  type PartyMember,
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
