import type { MapPoint } from './map';
import type { Bearing } from './nearby';
import type { MoveMode } from './path';
import type { EntityId } from './types';

/** Party size limit (server `CAPACITY`; design/12 D-186: 2~4 people, one alone is not a party). */
export const PARTY_MAX_MEMBERS = 4;

/**
 * One member in `snapshot.party`. Names and presence only: the exact HP/MP/position of party
 * members arrive in `snapshot.players` (`PartyPlayer`), not here.
 */
export interface PartyMember {
  /** Character reference (entity id); `party_kick` / `party_transfer` take it in `target_id`. */
  character_ref: EntityId;
  name: string;
  /** Offline members stay in the party (30 min; a leader 2 min) but sit out party moves and battles. */
  online: boolean;
}

/** `snapshot.party`: absent when the character is in no party. `members` is in join order, the leader included. */
export interface Party {
  id: number;
  leader: EntityId;
  members: PartyMember[];
  /**
   * The joint move in progress (D-187; server #540): a ready check or a party that has left.
   * Absent when there is none.
   */
  move?: PartyMove | null;
}

/** An invite this character received (`snapshot.party_invites`, event `party_invite_received`). */
export interface PartyInvite {
  invite_id: number;
  /** The inviting character. */
  from: EntityId;
  from_name: string;
  /** Server wall-clock Unix ms (same clock as `snapshot.clock.server_time_ms`); 60 s after sending. */
  expires_at_ms: number;
}

/**
 * Why a received invite is gone (event `party_invite_ended`). Accepting one sends no ended event
 * for that invite: the snapshot just stops listing it (other invites to the same person end `cancelled`).
 */
export type PartyInviteEnd = 'expired' | 'declined' | 'cancelled';

/** `snapshot.players[]` of a party member: exact values, visible to the party only (D-191). */
export interface PartyPlayer {
  visibility: 'party';
  id: EntityId;
  name: string;
  job: string;
  point: MapPoint;
  hp: number;
  max_hp: number;
  mp: number;
  max_mp: number;
  online: boolean;
}

/** `snapshot.players[]` of someone in perception range who is not in the party: coarse values only. */
export interface NearbyPlayer {
  visibility: 'nearby';
  name: string;
  job: string;
  bearing: Bearing;
  distance_km: number;
}

/** A `players` entry; entries with an unknown `visibility` are to be ignored. */
export type PlayerView = PartyPlayer | NearbyPlayer;

/** Real seconds the party has to answer a proposed joint move (design/12 D-187). */
export const READY_CHECK_SECONDS = 30;

/**
 * A joint move (D-187): the leader proposes a destination (`ready_check`, 30 s real time); everyone
 * ready leaves at once, or at the deadline with whoever is ready (`departed`). The party walks at
 * the slowest member's speed and meets encounters once per party. Those not ready stay where they
 * are, still in the party.
 * Positions of members are in `snapshot.players`.
 */
export interface PartyMove {
  /**
   * Used as `target_id` of `party_ready` / `party_split`. It changes at departure
   * (`pm_<n>` → `pm_d<departure game seconds>`): `party_split` takes the departed id.
   */
  move_id: string;
  state: 'ready_check' | 'departed';
  target: MapPoint;
  /** Place name when the destination is a location. */
  target_name?: string;
  /** The leader while checking; once departed it is derived (the leader if travelling, else the first traveller). */
  proposed_by: EntityId;
  /** The proposed travel mode. */
  mode: MoveMode;
  /** `ready_check` only: server wall-clock Unix ms the check ends. */
  deadline_ms?: number;
  /** `ready_check` only: the members who answered ready. */
  ready?: EntityId[];
  /** The party's speed averaged over the whole path (terrain-dependent): the slowest member's (of the online members while checking, of the travellers once departed). */
  speed_kmh: number;
  slowest: EntityId;
  /** `departed` only: who travels (this character included or not; the rest stayed). */
  participants?: EntityId[];
}

/** Why a joint move ended for this character (event `party_move_ended`). */
export type PartyMoveEnd =
  /** Nobody could leave (the proposer left or no one is able to go). */
  | 'cancelled'
  /** This character split off with 따로 가기 and stays where it is. */
  | 'split'
  /** The party's encounter stopped it (the roll is once per party; the roller gets `encounter_started`). */
  | 'encounter';
